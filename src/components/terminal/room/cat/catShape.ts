import * as THREE from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { skin, type Sdf } from './surfaceNets'

type Vec3 = [number, number, number]

/** A cat asleep on its belly, lying along x with its head to the left and turned to the viewer; origin under its middle */
export const HEAD: Vec3 = [-0.14, 0.074, 0.062]
/** Where the neck bends when the head lifts */
export const NECK: Vec3 = [-0.085, 0.055, 0.02]
export const HEAD_TURN = -0.22

const ellipsoid = ([cx, cy, cz]: Vec3, [rx, ry, rz]: Vec3): Sdf => (x, y, z) => {
  const [a, b, c] = [(x - cx) / rx, (y - cy) / ry, (z - cz) / rz]
  const k0 = Math.hypot(a, b, c)
  const k1 = Math.hypot(a / rx, b / ry, c / rz)
  return k1 === 0 ? -Math.min(rx, ry, rz) : (k0 * (k0 - 1)) / k1
}

const capsule = (a: Vec3, b: Vec3, r0: number, r1 = r0): Sdf => {
  const d = [b[0] - a[0], b[1] - a[1], b[2] - a[2]]
  const len2 = d[0] ** 2 + d[1] ** 2 + d[2] ** 2
  return (x, y, z) => {
    const t = Math.min(1, Math.max(0, ((x - a[0]) * d[0] + (y - a[1]) * d[1] + (z - a[2]) * d[2]) / len2))
    return Math.hypot(x - a[0] - d[0] * t, y - a[1] - d[1] * t, z - a[2] - d[2] * t) - (r0 + (r1 - r0) * t)
  }
}

/** Union that melts the two shapes together over a distance k */
const melt = (a: number, b: number, k: number) => {
  const h = Math.max(k - Math.abs(a - b), 0) / k
  return Math.min(a, b) - (h * h * k) / 4
}

/** From the head's own space (looking along +z) to the cat's */
const onHead = ([x, y, z]: Vec3): Vec3 => {
  const [c, s] = [Math.cos(HEAD_TURN), Math.sin(HEAD_TURN)]
  return [HEAD[0] + x * c + z * s, HEAD[1] + y, HEAD[2] - x * s + z * c]
}

const BODY: [Sdf, number][] = [
  [ellipsoid([0.025, 0.07, -0.012], [0.135, 0.072, 0.082]), 0],
  [ellipsoid([0.105, 0.064, 0.012], [0.078, 0.066, 0.084]), 0.05],
  [ellipsoid([-0.07, 0.062, 0.0], [0.068, 0.058, 0.066]), 0.05],
  // Front legs folded under the chin, one hind foot showing
  [capsule([-0.05, 0.026, 0.06], [-0.15, 0.016, 0.098], 0.019, 0.016), 0.022],
  [capsule([-0.15, 0.016, 0.098], [-0.178, 0.015, 0.102], 0.0165, 0.018), 0.01],
  [capsule([-0.11, 0.024, 0.03], [-0.205, 0.016, 0.072], 0.019, 0.017), 0.02],
  [capsule([0.1, 0.018, 0.084], [0.022, 0.014, 0.103], 0.018, 0.0165), 0.016],
]

const SKULL: [Sdf, number][] = [
  [ellipsoid(HEAD, [0.052, 0.044, 0.046]), 0.026],
  [ellipsoid(onHead([-0.02, -0.013, 0.016]), [0.024, 0.02, 0.022]), 0.016],
  [ellipsoid(onHead([0.02, -0.013, 0.016]), [0.024, 0.02, 0.022]), 0.016],
  [ellipsoid(onHead([-0.0085, -0.016, 0.044]), [0.0135, 0.0105, 0.0125]), 0.01],
  [ellipsoid(onHead([0.0085, -0.016, 0.044]), [0.0135, 0.0105, 0.0125]), 0.01],
  [capsule(onHead([0, 0.012, 0.037]), onHead([0, -0.006, 0.052]), 0.0095, 0.0068), 0.016],
]

export const catSdf: Sdf = (x, y, z) => {
  let d = 1
  for (const [part, k] of BODY) d = k ? melt(d, part(x, y, z), k) : part(x, y, z)
  for (const [part, k] of SKULL) d = melt(d, part(x, y, z), k)
  // Rests flat on whatever it sleeps on
  return Math.max(d, 0.002 - y)
}

/** Per vertex: how much it follows the head, how far along the tail, which ear, how pale the fur */
type Rig = (x: number, y: number, z: number) => [number, number, number, number]

function rigged(geometry: THREE.BufferGeometry, rig: Rig): THREE.BufferGeometry {
  const p = geometry.attributes.position
  const data = new Float32Array(p.count * 4)
  for (let i = 0; i < p.count; i++) data.set(rig(p.getX(i), p.getY(i), p.getZ(i)), i * 4)
  geometry.setAttribute('aRig', new THREE.BufferAttribute(data, 4))
  geometry.deleteAttribute('uv')
  return geometry
}

const smooth = THREE.MathUtils.smoothstep

const bodyRig: Rig = (x, y, z) => {
  const head = 1 - smooth(Math.hypot(x - HEAD[0], (y - HEAD[1]) * 1.1, z - HEAD[2]), 0.054, 0.082)
  const onPaws = 1 - smooth(y, 0.03, 0.042)
  const muzzle = onHead([0, -0.02, 0.048])
  const chin = 1 - smooth(Math.hypot(x - muzzle[0], y - muzzle[1], z - muzzle[2]), 0.012, 0.028)
  const paws = onPaws * smooth(z, 0.085, 0.1)
  return [head * (1 - onPaws), 0, 0, Math.max(chin, paws)]
}

/** Over the edge of the monitor and down its side, curling at the tip */
const TAIL = new THREE.CatmullRomCurve3(
  [[0.14, 0.03, -0.03], [0.19, 0.026, -0.012], [0.232, 0.022, 0.018], [0.26, -0.004, 0.04], [0.267, -0.06, 0.048], [0.266, -0.12, 0.052], [0.272, -0.17, 0.066], [0.29, -0.195, 0.088]].map((p) => new THREE.Vector3(...(p as Vec3)))
)
const TAIL_STEPS = 56
const TAIL_SIDES = 12

function tailGeometry(): THREE.BufferGeometry {
  const g = new THREE.TubeGeometry(TAIL, TAIL_STEPS, 0.0125, TAIL_SIDES, false)
  const p = g.attributes.position
  const centre = new THREE.Vector3()
  const along = new Float32Array(p.count)
  for (let i = 0; i < p.count; i++) {
    const t = Math.floor(i / (TAIL_SIDES + 1)) / TAIL_STEPS
    along[i] = t
    TAIL.getPointAt(t, centre)
    // Fuller at the root, rounded off at the tip
    const r = (1.1 - t * 0.35) * Math.sqrt(Math.min(1, (1 - t) * 14))
    p.setXYZ(i, centre.x + (p.getX(i) - centre.x) * r, centre.y + (p.getY(i) - centre.y) * r, centre.z + (p.getZ(i) - centre.z) * r)
  }
  let i = 0
  return rigged(g, () => [0, along[i++], 0, 0])
}

/** A cupped triangle with a rounded tip, its open side to the front */
function earGeometry(side: number): THREE.BufferGeometry {
  const g = new THREE.SphereGeometry(1, 24, 18)
  const p = g.attributes.position
  for (let i = 0; i < p.count; i++) {
    const up = (p.getY(i) + 1) / 2
    const width = 0.0225 * Math.pow(1 - up, 0.62) * Math.sqrt(Math.min(1, up * 8 + 0.6))
    const around = Math.hypot(p.getX(i), p.getZ(i)) || 1
    const [x, z] = [p.getX(i) / around, p.getZ(i) / around]
    const cup = z > 0 ? -0.55 * z * (1 - x * x) : z
    p.setXYZ(i, x * width, up * 0.036 - 0.018, cup * width * 0.42)
  }
  g.computeVertexNormals()
  g.rotateZ(side * -0.34)
  g.rotateY(HEAD_TURN + side * 0.3)
  g.rotateX(-0.08)
  g.translate(...onHead([side * 0.0315, 0.045, -0.002]))
  return rigged(g, () => [1, 0, side, 0])
}

const CELL = 0.006

export function buildCat(): THREE.BufferGeometry {
  const body = rigged(skin(catSdf, { min: [-0.24, -0.004, -0.115], max: [0.21, 0.16, 0.135] }, CELL), bodyRig)
  return mergeGeometries([body, tailGeometry(), earGeometry(-1), earGeometry(1)])
}

/** Points on the face, for the eyes, nose and whiskers */
export const FACE = { eye: (side: number) => onHead([side * 0.0215, 0.006, 0.0425]), nose: onHead([0, -0.0065, 0.0615]), whisker: (side: number) => onHead([side * 0.016, -0.016, 0.054]) }

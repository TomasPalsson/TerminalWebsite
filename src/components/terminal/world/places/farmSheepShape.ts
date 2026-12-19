import * as THREE from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { skin, type Sdf } from '../../room/cat/surfaceNets'
import { lathe } from '../../room/geometry'
import { capsule, ellipsoid, melt } from './farmSdf'

type Vec3 = [number, number, number]

/** A sheep stands on y = 0, looks along +z, and is about 0.8 m to the top of its back; these are the pivots of what moves */
export const NECK: Vec3 = [0, 0.6, 0.42]
/** The head is cast a little larger than the sums gave: faces carry the character */
const HEAD_SCALE = 1.14
export const NOSE: Vec3 = [0, NECK[1] + (0.535 - NECK[1]) * HEAD_SCALE, NECK[2] + (0.745 - NECK[2]) * HEAD_SCALE]
export const HIPS: Vec3[] = [[0.115, 0.44, 0.17], [-0.115, 0.44, 0.17], [0.115, 0.44, -0.2], [-0.115, 0.44, -0.2]]

/** What each vertex belongs to, so one shader can move legs, head and horns apart */
export const PART = { body: 0, head: 5, horn: 6 } as const

/** The fleece: a broad barrel with a thick neck, hung low like a long coat */
export function bodyField(): Sdf {
  const parts: Sdf[] = [
    ellipsoid([0, 0.5, 0.16], [0.205, 0.235, 0.27]),
    ellipsoid([0, 0.49, -0.19], [0.215, 0.235, 0.27]),
    ellipsoid([0, 0.37, 0], [0.22, 0.2, 0.4]),
    capsule([0, 0.56, 0.33], [0, 0.62, 0.46], 0.115, 0.09),
    capsule([0, 0.5, -0.42], [0, 0.4, -0.5], 0.06),
  ]
  return (x, y, z) => parts.reduce((d, f) => melt(d, f(x, y, z), 0.12), Infinity)
}

export function fleeceGeometry(cell = 0.1): THREE.BufferGeometry {
  const g = skin(bodyField(), { min: [-0.36, 0.1, -0.64], max: [0.36, 0.84, 0.64] }, cell)
  g.deleteAttribute('uv')
  return g
}

const EYES: Vec3[] = [[0.054, 0.617, 0.6], [-0.054, 0.617, 0.6]]

export function headField(): Sdf {
  const bits: [Sdf, number][] = [
    [ellipsoid([0, 0.6, 0.55], [0.066, 0.08, 0.092]), 0.05],
    [capsule([0, 0.585, 0.6], [0, 0.525, 0.74], 0.056, 0.036), 0.04],
    [capsule([0, 0.55, 0.62], [0, 0.505, 0.725], 0.034, 0.028), 0.02],
    [capsule([0.05, 0.635, 0.52], [0.155, 0.665, 0.49], 0.024, 0.012), 0.02],
    [capsule([-0.05, 0.635, 0.52], [-0.155, 0.665, 0.49], 0.024, 0.012), 0.02],
    ...EYES.map((e): [Sdf, number] => [ellipsoid(e, [0.016, 0.015, 0.017]), 0.012]),
  ]
  return (x, y, z) => bits.reduce((d, [f, k]) => melt(d, f(x, y, z), k), Infinity)
}

/** A point of the finished head, back in the space the head was sculpted in */
const unscaled = (x: number, y: number, z: number): Vec3 => [x / HEAD_SCALE, NECK[1] + (y - NECK[1]) / HEAD_SCALE, NECK[2] + (z - NECK[2]) / HEAD_SCALE]

/** 0 plain, 1 iris, 2 pupil, 3 nose: parts of the face that keep their own colour whatever the sheep wears */
function faceFlag(x: number, y: number, z: number): number {
  const eye = EYES.find((e) => Math.hypot(x - e[0], (y - e[1]) * 1.1, z - e[2]) < 0.0175 && Math.abs(x) > 0.05)
  if (eye) return Math.abs(y - eye[1]) < 0.0032 && Math.abs(x) > 0.058 ? 2 : 1
  return z > 0.712 && y < 0.552 ? 3 : 0
}

/** A leg: hoof, thin cannon, knuckle at the knee, then thickening into the fleece */
function legGeometry([x, , z]: Vec3): THREE.BufferGeometry {
  const g = lathe([[0.001, 0], [0.021, 0.001], [0.022, 0.028], [0.015, 0.045], [0.0135, 0.12], [0.02, 0.215], [0.016, 0.25], [0.026, 0.33], [0.045, 0.46], [0.001, 0.47]], 5)
  g.translate(x, 0, z)
  g.deleteAttribute('uv')
  return g
}

/** A horn: a tapering tube that curls back, round and forward again */
function hornGeometry(side: number): THREE.BufferGeometry {
  const points = [[0.04, 0.655, 0.53], [0.088, 0.715, 0.48], [0.15, 0.728, 0.4], [0.205, 0.672, 0.37], [0.225, 0.6, 0.42], [0.2, 0.55, 0.5], [0.15, 0.55, 0.54]]
  const curve = new THREE.CatmullRomCurve3(points.map(([x, y, z]) => new THREE.Vector3(x * side, y, z)))
  const [segments, sides] = [11, 5]
  const frames = curve.computeFrenetFrames(segments, false)
  const [positions, index] = [new Float32Array((segments + 1) * sides * 3), [] as number[]]
  const at = new THREE.Vector3()
  for (let i = 0; i <= segments; i++) {
    const t = i / segments
    curve.getPointAt(t, at)
    const radius = 0.027 * (1 - t) ** 0.8 + 0.004
    for (let j = 0; j < sides; j++) {
      const a = (j / sides) * Math.PI * 2
      const [c, s] = [Math.cos(a) * radius, Math.sin(a) * radius]
      new THREE.Vector3(at.x + frames.normals[i].x * c + frames.binormals[i].x * s, at.y + frames.normals[i].y * c + frames.binormals[i].y * s, at.z + frames.normals[i].z * c + frames.binormals[i].z * s).toArray(positions, (i * sides + j) * 3)
      if (i < segments) {
        const [p, q] = [i * sides + j, i * sides + ((j + 1) % sides)]
        index.push(p, q, p + sides, q, q + sides, p + sides)
      }
    }
  }
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.BufferAttribute(positions, 3))
  g.setIndex(index)
  g.computeVertexNormals()
  return g
}

type Piece = { geometry: THREE.BufferGeometry; part: number; tone: (x: number, y: number, z: number) => Vec3; flag?: (x: number, y: number, z: number) => number }

/** Adds what the shader reads per vertex, and merges everything into one geometry */
function tagged(pieces: Piece[]): THREE.BufferGeometry {
  const list = pieces.map(({ geometry: original, part, tone, flag }) => {
    // Lathes come unindexed and skins indexed; one kind or the other has to give
    const geometry = original.index ? original.toNonIndexed() : original
    const n = geometry.attributes.position.count
    const [rig, tint] = [new Float32Array(n * 4), new Float32Array(n * 3)]
    for (let i = 0; i < n; i++) {
      const [x, y, z] = [geometry.attributes.position.getX(i), geometry.attributes.position.getY(i), geometry.attributes.position.getZ(i)]
      rig.set([part, 0, 0, flag ? flag(x, y, z) : 0], i * 4)
      tint.set(tone(x, y, z), i * 3)
    }
    geometry.setAttribute('aRig', new THREE.BufferAttribute(rig, 4))
    geometry.setAttribute('aTone', new THREE.BufferAttribute(tint, 3))
    return geometry
  })
  return mergeGeometries(list)
}

const HORN_BAND = (x: number, y: number, z: number): Vec3 => {
  const k = 0.7 + 0.3 * Math.sin((x * 3 + y * 5 + z * 7) * 38)
  return [0.62 * k, 0.55 * k, 0.42 * k]
}

/** Everything of a sheep except the fleece, as one mesh: bare body inside the wool, four legs, head with ears, and horns */
export function sheepGeometry(): THREE.BufferGeometry {
  const body = fleeceGeometry(0.15)
  const head = skin(headField(), { min: [-0.19, 0.46, 0.4], max: [0.19, 0.74, 0.8] }, 0.028)
  head.deleteAttribute('uv')
  head.translate(-NECK[0], -NECK[1], -NECK[2]).scale(HEAD_SCALE, HEAD_SCALE, HEAD_SCALE).translate(...NECK)
  const legs = HIPS.map((h, i): Piece => ({ geometry: legGeometry(h), part: i + 1, tone: (_x, y) => (y < 0.03 ? [0.2, 0.19, 0.18] : [0.42, 0.4, 0.38]) }))
  return tagged([
    { geometry: body, part: PART.body, tone: () => [1, 1, 1] },
    ...legs,
    { geometry: head, part: PART.head, tone: (x, y, z) => (unscaled(x, y, z)[2] > 0.66 ? [0.85, 0.8, 0.78] : [1, 1, 1]), flag: (x, y, z) => faceFlag(...unscaled(x, y, z)) },
    { geometry: hornGeometry(1), part: PART.horn, tone: HORN_BAND },
    { geometry: hornGeometry(-1), part: PART.horn, tone: HORN_BAND },
  ])
}

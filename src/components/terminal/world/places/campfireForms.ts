import * as THREE from 'three'
import { mergeVertices } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import type { Part } from '../../room/geometry'
import { noise2 } from '../terrain'
import { made } from './farmSurface'

export type V3 = [number, number, number]

/** Smooth noise in 0..1 from a point: the terrain's own 2D noise, folded through the third axis */
export const n3 = (x: number, y: number, z: number) => noise2(x + y * 5.3 + 11, z - y * 3.1 + 7)

/** Welds loose triangles into one smooth skin */
function smooth(g: THREE.BufferGeometry): THREE.BufferGeometry {
  g.deleteAttribute('uv')
  g.deleteAttribute('normal')
  const welded = mergeVertices(g, 1e-4)
  welded.computeVertexNormals()
  return welded
}

/** A fieldstone: lumpy, worn round, sunk flat on the bottom */
export function stoneGeometry(w: number, h: number, d: number, seed: number, detail = 4): THREE.BufferGeometry {
  const g = new THREE.IcosahedronGeometry(1, detail)
  const p = g.attributes.position
  const v = new THREE.Vector3()
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i)
    const big = n3(v.x * 1.5 + seed, v.y * 1.5, v.z * 1.5)
    const fine = n3(v.x * 6 + seed, v.y * 6, v.z * 6)
    v.multiplyScalar(0.74 + big * 0.55 + fine * 0.13)
    v.set(v.x * w, v.y * h, v.z * d)
    if (v.y < -h * 0.45) v.y = -h * 0.45 + (v.y + h * 0.45) * 0.15
    p.setXYZ(i, v.x, v.y, v.z)
  }
  return smooth(g)
}

/** A drift or cap of snow: a low dome with a flat underside, lumpy where the wind worked it */
export function snowGeometry(w: number, d: number, h: number, seed: number, detail = 2): THREE.BufferGeometry {
  const g = new THREE.IcosahedronGeometry(1, detail)
  const p = g.attributes.position
  for (let i = 0; i < p.count; i++) {
    const [x, y, z] = [p.getX(i), p.getY(i), p.getZ(i)]
    const lump = 0.7 + n3(x * 2 + seed, y * 2, z * 2) * 0.6
    p.setXYZ(i, x * w * lump, Math.max(y, -0.05) * h * lump, z * d * lump)
  }
  return smooth(g)
}

/** Bark: long furrows running down the log, and a finer roughness over them */
const barkAt = (x: number, ang: number, seed: number) => {
  const [c, s] = [Math.cos(ang), Math.sin(ang)]
  const furrow = 1 - Math.abs(2 * n3(c * 3 + seed, s * 3, x * 0.8) - 1)
  return 1 + (furrow - 0.55) * 0.16 + (n3(c * 5 + seed, s * 5, x * 11) - 0.5) * 0.05
}

type LogOptions = { sides?: number; steps?: number; ends?: number }

/** A log along x, centred, bark ridged, ends worn round and dished where the saw went in */
export function logGeometry(len: number, r: number, seed: number, { sides = 18, steps = 10, ends = 1 }: LogOptions = {}): THREE.BufferGeometry {
  const half = len / 2
  const bevel = Math.min(0.06, r * 0.45) * ends
  // Rounded ends take four rings each; a squarer cut needs only two
  const edge = ends > 0.5 ? [0, 0.35, 1, 2.4] : [0, 1]
  const xs = edge.map((k) => -half + bevel * k)
  const inner = edge[edge.length - 1] * bevel
  for (let i = 1; i < steps; i++) xs.push(-half + inner + ((len - inner * 2) * i) / steps)
  xs.push(...edge.map((k) => half - bevel * k).reverse())
  const positions: number[] = []
  xs.forEach((x) => {
    const e = Math.max(0, bevel - (half - Math.abs(x))) / Math.max(bevel, 1e-6)
    for (let j = 0; j < sides; j++) {
      const ang = (j / sides) * Math.PI * 2
      const rr = r * (1 - 0.5 * e * e) * barkAt(x, ang, seed)
      positions.push(x, rr * Math.cos(ang) + Math.sin(x * 1.3 + seed) * r * 0.05, rr * Math.sin(ang))
    }
  })
  const index: number[] = []
  for (let i = 0; i < xs.length - 1; i++)
    for (let j = 0; j < sides; j++) {
      const [a, b] = [i * sides + j, i * sides + ((j + 1) % sides)]
      index.push(a, b, a + sides, b, b + sides, a + sides)
    }
  // Dished ends: the centre sits a little inside
  const last = (xs.length - 1) * sides
  positions.push(-half + 0.012, 0, 0, half - 0.012, 0, 0)
  const [c0, c1] = [xs.length * sides, xs.length * sides + 1]
  for (let j = 0; j < sides; j++) {
    const k = (j + 1) % sides
    index.push(c0, k, j, c1, last + j, last + k)
  }
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3))
  g.setIndex(index)
  g.computeVertexNormals()
  return g
}

/** A fleece thrown over a log lying along x: wavy at the edges, tufted, hanging down both sides */
export function drapeGeometry(len: number, r: number, spread: number, seed: number): THREE.BufferGeometry {
  const [nu, nv] = [34, 20]
  const positions: number[] = []
  for (let j = 0; j <= nv; j++) {
    const v = (j / nv) * 2 - 1
    const reach = len * (0.4 + 0.07 * noise2(v * 2.4 + seed, seed * 1.7))
    for (let i = 0; i <= nu; i++) {
      const u = (i / nu) * 2 - 1
      const x = u * reach
      const ang = Math.PI / 2 + v * spread
      const edge = Math.max(Math.abs(u), Math.abs(v))
      // Curls: ridged noise at two sizes, so the wool stands in locks rather than lying flat
      const curl = 1 - Math.abs(2 * n3(x * 20 + seed, ang * 15, 0) - 1)
      const tuft = curl * 0.04 + (1 - Math.abs(2 * n3(x * 45, ang * 34, seed) - 1)) * 0.025 - 0.02
      const rr = r + 0.03 + 0.025 * (1 - v * v) + tuft + 0.24 * Math.max(0, edge - 0.78) ** 2
      positions.push(x, rr * Math.sin(ang), rr * Math.cos(ang))
    }
  }
  const index: number[] = []
  for (let j = 0; j < nv; j++)
    for (let i = 0; i < nu; i++) {
      const a = j * (nu + 1) + i
      index.push(a, a + 1, a + nu + 1, a + 1, a + nu + 2, a + nu + 1)
    }
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3))
  g.setIndex(index)
  g.computeVertexNormals()
  return g
}

/**
 * A log along x sawn square at both ends: bark round it, the wood showing its rings where the saw went through.
 * It is built standing and laid over, because grain and rings are laid on about a thing's own upright (farmSurface.ts).
 */
export function sawnLog(len: number, r: number, seed: number, options: LogOptions, bark: string, wood: string): Part[] {
  const lay: V3 = [0, 0, -Math.PI / 2]
  const skin = logGeometry(len, r, seed, { ...options, ends: 0 }).rotateZ(Math.PI / 2)
  const faces = [1, -1].map((side) => new THREE.CylinderGeometry(r * 0.9, r * 0.9, 0.006, options.sides ?? 18).translate(0, side * (len / 2 + 0.001), 0))
  return [made('bark', { shape: skin, color: bark, turn: lay }), ...faces.map((shape) => made('end', { shape, color: wood, turn: lay }))]
}

const UP = new THREE.Vector3(0, 1, 0)

/** A rod from one point to another, possibly tapering to `top` at the far end */
export function rodBetween(a: V3, b: V3, radius: number, color: string, top = radius, sides = 8): Part {
  const [from, to] = [new THREE.Vector3(...a), new THREE.Vector3(...b)]
  const dir = to.clone().sub(from)
  const turn = new THREE.Euler().setFromQuaternion(new THREE.Quaternion().setFromUnitVectors(UP, dir.clone().normalize()))
  return { shape: new THREE.CylinderGeometry(top, radius, dir.length(), sides), color, at: from.add(to).multiplyScalar(0.5).toArray() as V3, turn: [turn.x, turn.y, turn.z] }
}

/** Moves a finished set of parts as one: turned, then lifted to `at` */
export function placed(parts: Part[], at: V3, turn: V3 = [0, 0, 0]): Part[] {
  const group = new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(...turn)).setPosition(...at)
  const [pos, quat, scale] = [new THREE.Vector3(), new THREE.Quaternion(), new THREE.Vector3()]
  return parts.map((part) => {
    const own = new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(...(part.turn ?? [0, 0, 0]))).setPosition(...(part.at ?? [0, 0, 0]))
    group.clone().multiply(own).decompose(pos, quat, scale)
    const e = new THREE.Euler().setFromQuaternion(quat)
    return { ...part, at: pos.toArray() as V3, turn: [e.x, e.y, e.z] as V3 }
  })
}

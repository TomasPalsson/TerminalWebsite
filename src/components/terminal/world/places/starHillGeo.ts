import * as THREE from 'three'
import { mergeVertices } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { rod, type Part } from '../../room/geometry'

export type V3 = [number, number, number]

const UP = new THREE.Vector3(0, 1, 0)
const SNOW = '#dfe9f5'
export { SNOW }

/** Euler angles that turn a part's own y axis to point along `dir` */
export function aim(dir: V3): V3 {
  const q = new THREE.Quaternion().setFromUnitVectors(UP, new THREE.Vector3(...dir).normalize())
  const e = new THREE.Euler().setFromQuaternion(q, 'XYZ')
  return [e.x, e.y, e.z]
}

type Limb = { r: number; top?: number; color: string; sides?: number }

/** A tapered rod from one point to another, thick end `r` at `a` */
export function between(a: V3, b: V3, { r, top = r, color, sides = 10 }: Limb): Part {
  const d: V3 = [b[0] - a[0], b[1] - a[1], b[2] - a[2]]
  return { shape: rod(r, Math.hypot(...d), sides, top), color, at: [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2], turn: aim(d) }
}

/** Moves a cluster of parts, built round its own origin, to `origin` and turns it by `yaw` about the vertical */
export function placeParts(parts: Part[], origin: V3, yaw: number): Part[] {
  const world = new THREE.Matrix4().makeRotationY(yaw).setPosition(...origin)
  return parts.map((p) => {
    const local = new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(...(p.turn ?? [0, 0, 0]))).setPosition(...(p.at ?? [0, 0, 0]))
    const m = world.clone().multiply(local)
    const [position, quaternion] = [new THREE.Vector3(), new THREE.Quaternion()]
    m.decompose(position, quaternion, new THREE.Vector3())
    const e = new THREE.Euler().setFromQuaternion(quaternion, 'XYZ')
    return { ...p, at: [position.x, position.y, position.z], turn: [e.x, e.y, e.z] }
  })
}

/** Where a point of a cluster ends up, for things that must line up with its parts */
export function placeAt(origin: V3, yaw: number, local: V3): V3 {
  const [c, s] = [Math.cos(yaw), Math.sin(yaw)]
  return [origin[0] + local[0] * c + local[2] * s, origin[1] + local[1], origin[2] - local[0] * s + local[2] * c]
}

const hash3 = (x: number, y: number, z: number) => {
  const h = Math.sin(x * 127.1 + y * 311.7 + z * 74.7) * 43758.5453
  return h - Math.floor(h)
}

/**
 * A fieldstone: a rounded block with a lumpy skin, about `w` by `h` by `d`. A few dozen triangles, smooth lit.
 * The lumps depend only on place, so the seam of the sphere does not open.
 */
export function stone(w: number, h: number, d: number, seed = 0, soft = false): THREE.BufferGeometry {
  const g = soft ? new THREE.SphereGeometry(1, 16, 8) : new THREE.SphereGeometry(1, 10, 6)
  const pos = g.attributes.position
  const noise = (x: number, y: number, z: number, k: number) => hash3(Math.round(x * k) + seed, Math.round(y * k), Math.round(z * k))
  for (let i = 0; i < pos.count; i++) {
    const [x, y, z] = [pos.getX(i), pos.getY(i), pos.getZ(i)]
    // Pushed towards a cube's corners, then roughened in two sizes: broad dents and small chips
    const boxy = (c: number) => Math.sign(c) * Math.abs(c) ** (soft ? 0.9 : 0.42)
    const lump = soft ? 0.94 + 0.12 * noise(x, y, z, 40) : 0.84 + 0.2 * noise(x, y, z, 5) + 0.08 * noise(x, y, z, 40)
    pos.setXYZ(i, ((boxy(x) * w) / 2) * lump, ((boxy(y) * h) / 2) * lump, ((boxy(z) * d) / 2) * lump)
  }
  // Welded, so the sphere's seam and poles light smoothly
  g.deleteAttribute('uv')
  g.deleteAttribute('normal')
  const welded = mergeVertices(g, 1e-4)
  welded.computeVertexNormals()
  return welded
}

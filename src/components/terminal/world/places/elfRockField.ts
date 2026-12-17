import * as THREE from 'three'
import { skin, type Sdf } from '../../room/cat/surfaceNets'
import type { Vec3 } from './elfRockGeo'

/** Rock space: ground at y 0, the village faces +z, the boulder is about 5 m across and 3.4 m high */

const hash3 = (x: number, y: number, z: number) => {
  let h = Math.imul(x, 374761393) ^ Math.imul(y, 668265263) ^ Math.imul(z, 1274126177)
  h = Math.imul(h ^ (h >>> 13), 1103515245)
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296
}
const fade = (t: number) => t * t * (3 - 2 * t)
const mix = (a: number, b: number, k: number) => a + (b - a) * k

function noise3(x: number, y: number, z: number): number {
  const [i, j, k] = [Math.floor(x), Math.floor(y), Math.floor(z)]
  const [u, v, w] = [fade(x - i), fade(y - j), fade(z - k)]
  const at = (a: number, b: number, c: number) => hash3(i + a, j + b, k + c)
  return mix(
    mix(mix(at(0, 0, 0), at(1, 0, 0), u), mix(at(0, 1, 0), at(1, 1, 0), u), v),
    mix(mix(at(0, 0, 1), at(1, 0, 1), u), mix(at(0, 1, 1), at(1, 1, 1), u), v),
    w
  )
}

/** Lumps at three sizes, about -0.5 .. 0.5 */
const lumps = (x: number, y: number, z: number) => noise3(x * 1.3, y * 1.3, z * 1.3) * 0.62 + noise3(x * 3.1 + 9, y * 3.1, z * 3.1) * 0.28 + noise3(x * 7.7, y * 7.7 + 4, z * 7.7) * 0.1 - 0.5

/** Distance to an ellipsoid, near enough */
function blob(x: number, y: number, z: number, [cx, cy, cz]: Vec3, [rx, ry, rz]: Vec3): number {
  const [a, b, c] = [(x - cx) / rx, (y - cy) / ry, (z - cz) / rz]
  const k0 = Math.hypot(a, b, c)
  const k1 = Math.hypot(a / rx, b / ry, c / rz)
  return k1 < 1e-6 ? -Math.min(rx, ry, rz) : (k0 * (k0 - 1)) / k1
}

/** Rounded box, for shelves and the pockets doors sit in */
function slab(x: number, y: number, z: number, half: Vec3, round: number): number {
  const q = [Math.abs(x) - half[0] + round, Math.abs(y) - half[1] + round, Math.abs(z) - half[2] + round]
  return Math.hypot(Math.max(q[0], 0), Math.max(q[1], 0), Math.max(q[2], 0)) + Math.min(Math.max(q[0], q[1], q[2]), 0) - round
}

const smin = (a: number, b: number, k: number) => {
  const h = Math.max(k - Math.abs(a - b), 0) / k
  return Math.min(a, b) - h * h * k * 0.25
}
const smax = (a: number, b: number, k: number) => -smin(-a, -b, k)

/** A niche cut into the rock: where it is, which way it faces (yaw) and how big */
export type Pocket = { at: Vec3; yaw: number; half: Vec3; round: number }

function pocketField(x: number, y: number, z: number, { at, yaw, half, round }: Pocket): number {
  const [dx, dy, dz] = [x - at[0], y - at[1], z - at[2]]
  const [c, s] = [Math.cos(yaw), Math.sin(yaw)]
  return slab(dx * c - dz * s, dy, dx * s + dz * c, half, round)
}

const BODY: [Vec3, Vec3][] = [
  [[0, 1.1, -0.2], [1.75, 1.15, 1.35]],
  [[-0.55, 2.0, -0.5], [1.0, 1.4, 0.9]],
  [[1.45, 0.7, 0.1], [0.95, 0.75, 0.85]],
  [[-1.6, 0.55, 0.2], [0.75, 0.6, 0.8]],
  [[1.0, 1.75, -0.65], [0.6, 0.9, 0.6]],
  [[-0.1, 0.45, 0.85], [1.2, 0.5, 0.55]],
]

/** The boulder before any doors are cut: lumpy lava rock, a crest, a pinnacle, a shoulder either side */
function raw(x: number, y: number, z: number): number {
  let d = 9
  for (const [c, r] of BODY) d = smin(d, blob(x, y, z, c, r), 0.6)
  // Cracks and creases, where the lava cooled and split
  const crack = Math.pow(1 - Math.abs(2 * noise3(x * 2.1 + 3, y * 2.6, z * 2.1) - 1), 9)
  return smax(d + lumps(x, y, z) * 0.3 + crack * 0.13, -y - 0.12, 0.1)
}

/** The rock with its niches cut */
export const rockField = (pockets: Pocket[]): Sdf => {
  // A niche only matters near itself
  const reach = pockets.map((p) => Math.hypot(...p.half) + 0.3)
  return (x, y, z) => {
    let d = raw(x, y, z)
    pockets.forEach((p, i) => {
      if (Math.abs(x - p.at[0]) < reach[i] && Math.abs(y - p.at[1]) < reach[i] && Math.abs(z - p.at[2]) < reach[i]) d = smax(d, -pocketField(x, y, z, p), 0.05)
    })
    return d
  }
}

export type Surface = { at: Vec3; normal: Vec3 }

/** Where a ray from `from` along `dir` first meets the rock, and which way the surface faces there */
export function hitRock(field: Sdf, from: Vec3, dir: Vec3): Surface {
  let t = 0
  for (let i = 0; i < 100; i++) {
    const d = field(from[0] + dir[0] * t, from[1] + dir[1] * t, from[2] + dir[2] * t)
    if (d < 0.002) break
    t += Math.max(d * 0.8, 0.004)
  }
  const at: Vec3 = [from[0] + dir[0] * t, from[1] + dir[1] * t, from[2] + dir[2] * t]
  const e = 0.01
  const n = new THREE.Vector3(field(at[0] + e, at[1], at[2]) - field(at[0] - e, at[1], at[2]), field(at[0], at[1] + e, at[2]) - field(at[0], at[1] - e, at[2]), field(at[0], at[1], at[2] + e) - field(at[0], at[1], at[2] - e)).normalize()
  return { at, normal: n.toArray() as Vec3 }
}

/** Surface straight in front of (x, y), and the one straight below (x, z) for things that stand on the rock */
export const frontAt = (field: Sdf, x: number, y: number) => hitRock(field, [x, y, 3], [0, 0, -1])
export const topAt = (field: Sdf, x: number, z: number) => hitRock(field, [x, 4, z], [0, -1, 0])

const CELL = 0.09

export function rockGeometry(pockets: Pocket[]): THREE.BufferGeometry {
  return skin(rockField(pockets), { min: [-2.8, -0.2, -2.3], max: [2.8, 3.7, 2.3] }, CELL)
}

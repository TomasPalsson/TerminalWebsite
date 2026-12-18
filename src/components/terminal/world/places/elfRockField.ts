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
  const i = Math.floor(x)
  const j = Math.floor(y)
  const k = Math.floor(z)
  const u = fade(x - i)
  const v = fade(y - j)
  const w = fade(z - k)
  const near = mix(mix(hash3(i, j, k), hash3(i + 1, j, k), u), mix(hash3(i, j + 1, k), hash3(i + 1, j + 1, k), u), v)
  const far = mix(mix(hash3(i, j, k + 1), hash3(i + 1, j, k + 1), u), mix(hash3(i, j + 1, k + 1), hash3(i + 1, j + 1, k + 1), u), v)
  return mix(near, far, w)
}

/** Lumps at three sizes, about -0.5 .. 0.5 */
const lumps = (x: number, y: number, z: number) => noise3(x * 1.3, y * 1.3, z * 1.3) * 0.62 + noise3(x * 3.1 + 9, y * 3.1, z * 3.1) * 0.28 + noise3(x * 7.7, y * 7.7 + 4, z * 7.7) * 0.1 - 0.5

/** Distance to an ellipsoid, near enough */
function blob(x: number, y: number, z: number, c: Vec3, r: Vec3): number {
  const a = (x - c[0]) / r[0]
  const b = (y - c[1]) / r[1]
  const d = (z - c[2]) / r[2]
  const k0 = Math.sqrt(a * a + b * b + d * d)
  const k1 = Math.sqrt((a / r[0]) ** 2 + (b / r[1]) ** 2 + (d / r[2]) ** 2)
  return k1 < 1e-6 ? -Math.min(r[0], r[1], r[2]) : (k0 * (k0 - 1)) / k1
}

/** Rounded box, for shelves and the pockets doors sit in */
function slab(x: number, y: number, z: number, half: Vec3, round: number): number {
  const a = Math.abs(x) - half[0] + round
  const b = Math.abs(y) - half[1] + round
  const c = Math.abs(z) - half[2] + round
  const [oa, ob, oc] = [Math.max(a, 0), Math.max(b, 0), Math.max(c, 0)]
  return Math.sqrt(oa * oa + ob * ob + oc * oc) + Math.min(Math.max(a, b, c), 0) - round
}

const smin = (a: number, b: number, k: number) => {
  const h = Math.max(k - Math.abs(a - b), 0) / k
  return Math.min(a, b) - h * h * k * 0.25
}
const smax = (a: number, b: number, k: number) => -smin(-a, -b, k)

/** A niche cut into the rock: where it is, which way it faces (yaw) and how big */
export type Pocket = { at: Vec3; yaw: number; half: Vec3; round: number }

const BODY: [Vec3, Vec3][] = [
  [[0, 1.1, -0.2], [1.75, 1.15, 1.35]],
  [[-0.55, 2.0, -0.5], [1.0, 1.4, 0.9]],
  [[1.45, 0.7, 0.1], [0.95, 0.75, 0.85]],
  [[-1.6, 0.55, 0.2], [0.75, 0.6, 0.8]],
  [[1.0, 1.75, -0.65], [0.6, 0.9, 0.6]],
  [[-0.1, 0.45, 0.85], [1.2, 0.5, 0.55]],
]

/** Lumps and cracks move the skin no further than this, so beyond it only the smooth body need be asked */
const FAR = 0.5

/**
 * The boulder before any doors are cut: lumpy lava rock, a crest, a pinnacle, a shoulder either side.
 * `quick` leaves the lumps out wherever they could not reach the surface: right near it, wrong far from it.
 */
function raw(x: number, y: number, z: number, quick: boolean): number {
  let d = 9
  for (const [c, r] of BODY) d = smin(d, blob(x, y, z, c, r), 0.6)
  if (quick && Math.abs(d) > FAR) return smax(d, -y - 0.12, 0.1)
  // Cracks and creases, where the lava cooled and split
  const crack = Math.pow(1 - Math.abs(2 * noise3(x * 2.1 + 3, y * 2.6, z * 2.1) - 1), 9)
  return smax(d + lumps(x, y, z) * 0.3 + crack * 0.13, -y - 0.12, 0.1)
}

/** The rock with its niches cut. `quick` is for skinning it (see `raw`); whoever measures distances asks for the true one. */
export const rockField = (pockets: Pocket[], quick = false): Sdf => {
  // A niche only matters near itself
  const near = pockets.map((p) => ({ ...p, reach: Math.hypot(...p.half) + 0.3, c: Math.cos(p.yaw), s: Math.sin(p.yaw) }))
  return (x, y, z) => {
    let d = raw(x, y, z, quick)
    for (const { at, half, round, reach, c, s } of near) {
      const dx = x - at[0]
      const dy = y - at[1]
      const dz = z - at[2]
      if (Math.abs(dx) < reach && Math.abs(dy) < reach && Math.abs(dz) < reach) d = smax(d, -slab(dx * c - dz * s, dy, dx * s + dz * c, half, round), 0.05)
    }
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

/** For seeing from far off the skin is made of fewer, larger faces over the same rock */
export const FAR_CELL = 0.14

export function rockGeometry(pockets: Pocket[], cell = CELL): THREE.BufferGeometry {
  return skin(rockField(pockets, true), { min: [-2.8, -0.2, -2.3], max: [2.8, 3.7, 2.3] }, cell)
}

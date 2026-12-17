import type { Sdf } from '../../room/cat/surfaceNets'

type Vec3 = [number, number, number]

/** Close enough to a true ellipsoid distance for skinning */
export const ellipsoid = ([cx, cy, cz]: Vec3, [rx, ry, rz]: Vec3): Sdf => (x, y, z) => {
  const [a, b, c] = [(x - cx) / rx, (y - cy) / ry, (z - cz) / rz]
  const k0 = Math.hypot(a, b, c)
  const k1 = Math.hypot(a / rx, b / ry, c / rz)
  return k1 === 0 ? -Math.min(rx, ry, rz) : (k0 * (k0 - 1)) / k1
}

export const capsule = (a: Vec3, b: Vec3, r0: number, r1 = r0): Sdf => {
  const d = [b[0] - a[0], b[1] - a[1], b[2] - a[2]]
  const len2 = d[0] ** 2 + d[1] ** 2 + d[2] ** 2
  return (x, y, z) => {
    const t = Math.min(1, Math.max(0, ((x - a[0]) * d[0] + (y - a[1]) * d[1] + (z - a[2]) * d[2]) / len2))
    return Math.hypot(x - a[0] - d[0] * t, y - a[1] - d[1] * t, z - a[2] - d[2] * t) - (r0 + (r1 - r0) * t)
  }
}

/** Union that melts shapes together over a distance k */
export const melt = (a: number, b: number, k: number) => {
  const h = Math.max(k - Math.abs(a - b), 0) / k
  return Math.min(a, b) - (h * h * k) / 4
}

/** Intersection with a rounded edge */
export const meltMax = (a: number, b: number, k: number) => -melt(-a, -b, k)

/** Union of fields, each melted into the rest */
export const unionOf = (fields: Sdf[], k: number): Sdf => (x, y, z) => fields.reduce((d, f) => melt(d, f(x, y, z), k), Infinity)

const hash3 = (x: number, y: number, z: number) => {
  const h = Math.imul(Math.imul(x, 374761393) ^ Math.imul(y, 668265263) ^ Math.imul(z, 1274126177), 2246822519)
  return ((h ^ (h >>> 15)) >>> 0) / 4294967296
}

/** Smooth value noise in three dimensions, 0..1 */
export function noise3(x: number, y: number, z: number): number {
  const [i, j, k] = [Math.floor(x), Math.floor(y), Math.floor(z)]
  const [u, v, w] = [x - i, y - j, z - k].map((t) => t * t * (3 - 2 * t))
  const at = (a: number, b: number, c: number) => hash3(i + a, j + b, k + c)
  const mix = (a: number, b: number, t: number) => a + (b - a) * t
  return mix(
    mix(mix(at(0, 0, 0), at(1, 0, 0), u), mix(at(0, 1, 0), at(1, 1, 0), u), v),
    mix(mix(at(0, 0, 1), at(1, 0, 1), u), mix(at(0, 1, 1), at(1, 1, 1), u), v),
    w
  )
}

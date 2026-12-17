import type { Sdf } from '../../room/cat/surfaceNets'

export type V3 = [number, number, number]

/** Horse space: metres, +z is the way it faces, +y up, origin on the ground under the middle of the barrel */
export const NECK_BASE: V3 = [0, 1.12, 0.46]
export const POLL: V3 = [0, 1.6, 0.98]
/** From the poll along the face to the muzzle, and the way the forehead faces */
export const FACE_AXIS: V3 = [0, -0.65, 0.76]
export const FACE_UP: V3 = [0, 0.76, 0.65]

/** A pony's head is short and broad for a horse's */
const HEAD_SHORTEN = 0.84

/** A point on the head: `a` along the face from the poll, `n` out of the forehead, `x` to the side */
export const onHead = (a: number, n: number, x = 0): V3 => [
  POLL[0] + x,
  POLL[1] + FACE_AXIS[1] * a * HEAD_SHORTEN + FACE_UP[1] * n,
  POLL[2] + FACE_AXIS[2] * a * HEAD_SHORTEN + FACE_UP[2] * n,
]

/** Joints of the legs, front then hind: hip, knee (or hock), fetlock; for the right side, x is mirrored */
export const JOINTS: [V3, V3, V3][] = [
  [[0.155, 1.0, 0.38], [0.155, 0.385, 0.43], [0.155, 0.105, 0.44]],
  [[0.17, 1.08, -0.44], [0.16, 0.47, -0.62], [0.16, 0.105, -0.55]],
]

export const ellipsoid = ([cx, cy, cz]: V3, [rx, ry, rz]: V3): Sdf => (x, y, z) => {
  const [a, b, c] = [(x - cx) / rx, (y - cy) / ry, (z - cz) / rz]
  const k0 = Math.hypot(a, b, c)
  const k1 = Math.hypot(a / rx, b / ry, c / rz)
  return k1 === 0 ? -Math.min(rx, ry, rz) : (k0 * (k0 - 1)) / k1
}

export const capsule = (a: V3, b: V3, r0: number, r1 = r0): Sdf => {
  const d = [b[0] - a[0], b[1] - a[1], b[2] - a[2]]
  const len2 = d[0] ** 2 + d[1] ** 2 + d[2] ** 2
  return (x, y, z) => {
    const t = Math.min(1, Math.max(0, ((x - a[0]) * d[0] + (y - a[1]) * d[1] + (z - a[2]) * d[2]) / len2))
    return Math.hypot(x - a[0] - d[0] * t, y - a[1] - d[1] * t, z - a[2] - d[2] * t) - (r0 + (r1 - r0) * t)
  }
}

/** Union that melts the shapes together over a distance k */
export const melt = (a: number, b: number, k: number) => {
  const h = Math.max(k - Math.abs(a - b), 0) / k
  return Math.min(a, b) - (h * h * k) / 4
}

/** Narrower or wider across the body */
const across = (sdf: Sdf, k: number): Sdf => (x, y, z) => sdf(x / k, y, z)
/** The same on both sides of the middle */
const mirrored = (sdf: Sdf): Sdf => (x, y, z) => sdf(Math.abs(x), y, z)

export const meltAll = (parts: [Sdf, number][]): Sdf => (x, y, z) => {
  let d = parts[0][0](x, y, z)
  for (let i = 1; i < parts.length; i++) d = melt(d, parts[i][0](x, y, z), parts[i][1])
  return d
}

/** Barrel, quarters, shoulders, withers and the thick arched neck */
export const TORSO: Sdf = meltAll([
  [ellipsoid([0, 0.9, 0.02], [0.3, 0.38, 0.62]), 0],
  [ellipsoid([0, 0.87, 0.42], [0.26, 0.38, 0.26]), 0.1],
  [ellipsoid([0, 1.0, -0.43], [0.28, 0.34, 0.3]), 0.1],
  [ellipsoid([0, 0.88, -0.62], [0.22, 0.3, 0.18]), 0.08],
  [mirrored(ellipsoid([0.16, 0.82, -0.44], [0.14, 0.36, 0.22])), 0.08],
  [mirrored(ellipsoid([0.18, 0.84, 0.36], [0.11, 0.34, 0.2])), 0.08],
  [ellipsoid([0, 1.27, 0.3], [0.07, 0.1, 0.2]), 0.06],
  [across(capsule([0, 1.05, 0.42], [0, 1.56, 0.97], 0.2, 0.084), 1.0), 0.1],
  [across(capsule([0, 1.34, 0.46], [0, 1.58, 0.9], 0.115, 0.06), 0.9), 0.08],
])

/** A wedge: broad forehead, deep cheek, a long straight face, a soft muzzle with flared nostrils */
export const HEAD: Sdf = meltAll([
  [capsule(onHead(0.0, 0.005), onHead(0.3, 0.012), 0.098, 0.056), 0],
  [ellipsoid(onHead(0.13, -0.125), [0.092, 0.118, 0.105]), 0.04],
  [capsule(onHead(0.16, -0.105), onHead(0.44, -0.066), 0.058, 0.032), 0.04],
  [across(capsule(onHead(0.34, 0.0), onHead(0.505, -0.01), 0.046, 0.04), 1.12), 0.03],
  [mirrored(ellipsoid(onHead(0.49, 0.012, 0.027), [0.02, 0.022, 0.022])), 0.02],
])

const front: [Sdf, number][] = [
  [capsule([0.16, 0.84, 0.4], [0.155, 0.44, 0.42], 0.108, 0.066), 0],
  [ellipsoid([0.155, 0.385, 0.43], [0.058, 0.062, 0.062]), 0.03],
  [capsule([0.155, 0.38, 0.425], [0.155, 0.14, 0.43], 0.044, 0.038), 0.03],
  [ellipsoid([0.155, 0.105, 0.44], [0.048, 0.052, 0.055]), 0.03],
  [capsule([0.155, 0.11, 0.44], [0.155, 0.05, 0.475], 0.036, 0.034), 0.02],
  [capsule([0.155, 0.045, 0.475], [0.155, 0.012, 0.5], 0.053, 0.06), 0.02],
]
const hind: [Sdf, number][] = [
  [capsule([0.17, 0.84, -0.4], [0.16, 0.52, -0.6], 0.12, 0.06), 0],
  [ellipsoid([0.16, 0.47, -0.62], [0.054, 0.058, 0.058]), 0.03],
  [capsule([0.16, 0.5, -0.62], [0.16, 0.6, -0.7], 0.036, 0.03), 0.03],
  [capsule([0.16, 0.47, -0.61], [0.16, 0.14, -0.55], 0.046, 0.038), 0.03],
  [ellipsoid([0.16, 0.105, -0.55], [0.048, 0.05, 0.055]), 0.03],
  [capsule([0.16, 0.11, -0.55], [0.16, 0.05, -0.52], 0.036, 0.034), 0.02],
  [capsule([0.16, 0.045, -0.52], [0.16, 0.012, -0.495], 0.053, 0.06), 0.02],
]

const FRONT_LEG = meltAll(front)
const HIND_LEG = meltAll(hind)

/** All four legs, flat on the ground and ending inside the body */
export const LEGS: Sdf = (x, y, z) => Math.max(Math.min(FRONT_LEG(Math.abs(x), y, z), HIND_LEG(Math.abs(x), y, z)), -y, y - 0.8)

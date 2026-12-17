import { NECK_BASE, POLL, type V3 } from './horsesSdf'

/** How the neck and head are held: bend of the whole neck (down is positive), flex of the head at the poll, turn */
export type NeckPose = { bend: number; flex: number; yaw: number }

export const rotX = ([x, y, z]: V3, a: number): V3 => [x, y * Math.cos(a) - z * Math.sin(a), y * Math.sin(a) + z * Math.cos(a)]
export const rotY = ([x, y, z]: V3, a: number): V3 => [x * Math.cos(a) + z * Math.sin(a), y, -x * Math.sin(a) + z * Math.cos(a)]
const sub = (a: V3, b: V3): V3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]]
const add = (a: V3, b: V3): V3 => [a[0] + b[0], a[1] + b[1], a[2] + b[2]]

/** Where a point of the neck or head goes: the same turn the vertex shader makes, `t` along the neck from its base */
export function neckPose(p: V3, t: number, head: boolean, k: NeckPose): V3 {
  let q = p
  if (head) q = add(POLL, rotX(sub(q, POLL), k.flex))
  return add(NECK_BASE, rotY(rotX(sub(q, NECK_BASE), k.bend * t), k.yaw * t))
}

/** Out of horse space into the world: heading, then place */
export function toWorld(p: V3, x: number, y: number, z: number, heading: number): V3 {
  const [rx, ry, rz] = rotY(p, heading)
  return [rx + x, ry + y, rz + z]
}

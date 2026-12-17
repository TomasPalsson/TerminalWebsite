import * as THREE from 'three'
import type { Handle } from './touches'
import { grab, release, type Vec } from './physics'

/** The one thing in hand, and how far in front of the eye it is held */
let carried: { handle: Handle; distance: number } | null = null

export const isCarrying = () => carried !== null

export function pickUp(handle: Handle, camera: THREE.Camera) {
  if (!handle.body) return
  const { x, y, z } = handle.body.at
  grab(handle.body)
  carried = { handle, distance: Math.min(1.1, camera.position.distanceTo(new THREE.Vector3(x, y, z))) }
}

/** Holds it on the ray through `pointer` (-1..1 across the screen) */
export function carry(camera: THREE.Camera, pointer: { x: number; y: number }) {
  if (!carried?.handle.body) return
  const ray = new THREE.Vector3(pointer.x, pointer.y, 0.5).unproject(camera).sub(camera.position).normalize()
  const { x, y, z } = ray.multiplyScalar(carried.distance).add(camera.position)
  carried.handle.body.hand = { x, y, z }
}

export function letGo(push?: Vec) {
  if (carried?.handle.body) release(carried.handle.body, push)
  carried = null
}

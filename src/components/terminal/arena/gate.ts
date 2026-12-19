import * as THREE from 'three'
import { ALCOVE, ROOM } from '../exhibits'

/**
 * The portal joins two places like a doorway: its plane in the room (the nook's far wall, walked through going -x)
 * is the same plane as one in the arena (crossed going -z, just ahead of where a run starts).
 */
export const GATE = { x: ALCOVE.minX, z: (ALCOVE.minZ + ALCOVE.maxZ) / 2, width: 1.2, height: 2.1 } as const
/** Where the gate stands in the arena: a run starts at z = 8, a step past it */
export const ARENA_GATE_Z = 7.65
/** A quarter turn: facing -x in the room is facing -z in the arena */
const TURN = -Math.PI / 2

/** Room space → arena space, floor onto floor */
export const ROOM_TO_ARENA = new THREE.Matrix4()
  .makeTranslation(0, 0, ARENA_GATE_Z)
  .multiply(new THREE.Matrix4().makeRotationY(TURN))
  .multiply(new THREE.Matrix4().makeTranslation(-GATE.x, -ROOM.floorY, -GATE.z))

const euler = new THREE.Euler(0, 0, 0, 'YXZ')
const spot = new THREE.Vector3()

/** Where a room camera stands and looks, in arena terms (eye height is the arena's own) */
export function arenaPose(camera: THREE.PerspectiveCamera) {
  spot.copy(camera.position).applyMatrix4(ROOM_TO_ARENA)
  euler.setFromQuaternion(camera.quaternion, 'YXZ')
  return { x: spot.x, z: spot.z, yaw: euler.y + TURN, pitch: euler.x, fov: camera.fov }
}

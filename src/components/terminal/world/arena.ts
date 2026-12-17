import * as THREE from 'three'
import type { Place } from '../sceneStore'
import { ROOM } from '../exhibits'
import { clampToWorld, floorAt } from './colliders'
import { onIce } from './ice'
import { arrival } from './place'

/** What walking is like somewhere: where you start, what stops you, what is underfoot */
export type Arena = {
  start: () => { x: number; z: number; look: THREE.Vector3 }
  clamp: (p: THREE.Vector3, previous: THREE.Vector3) => void
  floor: (x: number, z: number) => number
  /** How quickly the feet get and lose their grip, per second */
  grip: (x: number, z: number) => number
  speed: number
  eye: number
}

/** A step out from the cabin's door */
const DOORSTEP = { x: -1.35, z: 8.2 } as const

const outdoors: Arena = {
  start: () => {
    const { resume } = arrival
    const { x, z } = resume ?? DOORSTEP
    const yaw = resume?.yaw ?? -1.95
    return { x, z, look: new THREE.Vector3(x - Math.sin(yaw) * 10, floorAt(x, z) + 2.6, z - Math.cos(yaw) * 10) }
  },
  clamp: clampToWorld,
  floor: floorAt,
  grip: (x, z) => (onIce(x, z) ? 0.9 : 9),
  speed: 3.1,
  eye: 1.62,
}

/** The room's own rules live with the furniture, so they are handed in */
export const arenaOf = (place: Place, clampToRoom: Arena['clamp']): Arena =>
  place === 'world'
    ? outdoors
    : { start: () => (arrival.throughDoor ? AT_DOOR : AT_DESK), clamp: clampToRoom, floor: () => ROOM.floorY, grip: () => 9, speed: 1.7, eye: 1.55 }

const AT_DESK = { x: 0, z: 2.9, look: new THREE.Vector3(0, 0.4, 0.2) }
const AT_DOOR = { x: -1.35, z: 4.1, look: new THREE.Vector3(-0.6, 0.6, 0) }

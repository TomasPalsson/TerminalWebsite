import * as THREE from 'three'
import { SEA_LEVEL } from '../terrain'
import type { Fishing } from './pierFishing'
import { FISH_LANDS, PX, ROD_TIP, Z1 } from './pierLayout'

type Pose = { x: number; y: number; z: number; set: (x: number, y: number, z: number) => void }

/** Where the float comes to rest on the water */
export const WATER_SPOT = { x: PX + 1.9, y: SEA_LEVEL + 0.012, z: Z1 - 6.4 }
/** The bobber on its short line, while the rod is at rest */
const HANG = { x: ROD_TIP[0], y: ROD_TIP[1] - 0.9, z: ROD_TIP[2] }

const mix = (a: number, b: number, k: number) => a + (b - a) * k
const smooth = (k: number) => k * k * (3 - 2 * k)

/** Where the float is: hanging, in flight, bobbing, dipping or riding the fish up. Returns how much the line sags. */
export function floatPose(rod: Fishing, t: number, float: Pose): number {
  const k = rod.progress
  switch (rod.phase) {
    case 'casting': {
      const s = smooth(k)
      float.set(mix(HANG.x, WATER_SPOT.x, s), mix(HANG.y, WATER_SPOT.y, k * k) + 1.7 * Math.sin(Math.PI * k) * (1 - k * 0.3), mix(HANG.z, WATER_SPOT.z, s))
      return 0.25 * Math.sin(Math.PI * k)
    }
    case 'waiting':
      float.set(WATER_SPOT.x + 0.04 * Math.sin(t * 0.6), WATER_SPOT.y + 0.014 * Math.sin(t * 1.7) + 0.006 * Math.sin(t * 3.1), WATER_SPOT.z + 0.05 * Math.cos(t * 0.5))
      return 0.35 + 0.05 * Math.sin(t * 0.8)
    case 'bite': {
      const pull = Math.min(1, rod.since * 6)
      float.set(WATER_SPOT.x + 0.03 * Math.sin(t * 17), WATER_SPOT.y - 0.1 * pull * (0.55 + 0.45 * Math.sin(rod.since * 27)), WATER_SPOT.z - 0.05 * pull)
      return 0.22
    }
    case 'landing':
      fishPose(rod, float)
      float.y += 0.3
      return 0.02
    default:
      float.set(HANG.x + 0.05 * Math.sin(t * 0.9), HANG.y, HANG.z + 0.06 * Math.cos(t * 0.7))
      return 0
  }
}

/** The fish's body: out of the water in an arc and down onto the planks, then flopping about */
export function fishPose(rod: Fishing, fish: Pose) {
  const k = rod.phase === 'landing' ? rod.progress : 1
  const s = smooth(k)
  const hop = rod.phase === 'landed' ? Math.max(0, Math.sin(rod.since * 15)) * 0.05 * Math.exp(-rod.since * 0.9) : 0
  fish.set(mix(WATER_SPOT.x, FISH_LANDS[0], s), mix(WATER_SPOT.y, FISH_LANDS[1], k) + 2.4 * Math.sin(Math.PI * k) + hop, mix(WATER_SPOT.z, FISH_LANDS[2], s))
}

const FISH_AT = new THREE.Vector3()

/** Puts the fish mesh where the line has brought it: upright in the air, tumbling a little, settling on its side */
export function placeFish(mesh: THREE.Mesh, rod: Fishing) {
  mesh.visible = rod.phase === 'landing' || rod.phase === 'landed'
  fishPose(rod, FISH_AT)
  mesh.position.copy(FISH_AT)
  const k = rod.phase === 'landing' ? rod.progress : 1
  const twitch = rod.phase === 'landed' ? 0.5 + 0.1 * Math.sin(rod.since * 15) * Math.exp(-rod.since) : Math.PI * 0.5 * (1 - k)
  mesh.rotation.set(-(Math.PI / 2) * (1 - k), twitch, Math.sin(k * Math.PI * 3) * 0.5 * (1 - k))
}

/** Rings on the water: slow while waiting, quick at the bite, a splash as the fish leaves */
export function driveRings(mesh: THREE.Mesh<THREE.PlaneGeometry, THREE.ShaderMaterial>, rod: Fishing) {
  const near = rod.phase === 'waiting' || rod.phase === 'bite' || (rod.phase === 'landing' && rod.since < 0.9)
  const { uPower, uAge } = mesh.material.uniforms
  mesh.visible = near
  uPower.value = near ? (rod.phase === 'waiting' ? 0.4 : 0.9) : 0
  uAge.value = rod.phase === 'waiting' ? (rod.since % 2.6) / 2.6 : rod.phase === 'bite' ? (rod.since * 1.3) % 1 : rod.since / 0.9
}

import { ARENA, type PlayerInput } from './types'

/**
 * The player, shared: PlayerRig writes it every frame (position, aim, trigger), Arena.tsx hands it to the
 * simulation and sets `speed` from the upgrades. Arena-local coordinates.
 */
export const pilot: PlayerInput & {
  /** Multiplier on move speed, from the run's stats */
  speed: number
  /** Multiplier on the dash cooldown, from the run's stats */
  dashCd: number
  /** Pointer is locked to the canvas, so the mouse aims */
  locked: boolean
} = {
  x: 0,
  y: ARENA.eye,
  z: 8,
  dir: { x: 0, y: 0, z: -1 },
  muzzle: { x: 0.25, y: ARENA.eye - 0.2, z: 7.4 },
  firing: false,
  invulnerable: false,
  speed: 1,
  dashCd: 1,
  locked: false,
}

/**
 * Camera juice, added to by Arena.tsx when things happen, eased back to 0 by PlayerRig every frame.
 * shake: metres of jitter · recoil: 0..1 gun kick · kick: degrees of extra field of view.
 */
export const juice = { shake: 0, recoil: 0, kick: 0 }

/** Set when the player walked in through the portal: the run starts where they came through, looking where they looked */
export const entry: { pose: { x: number; z: number; yaw: number; pitch: number; fov: number } | null } = { pose: null }

/** Puts the player back at the start, facing the middle (or at the portal, the first time after walking in) */
export function resetPilot() {
  const at = entry.pose ?? { x: 0, z: 8 }
  Object.assign(pilot, { x: at.x, y: ARENA.eye, z: at.z, firing: false, invulnerable: false, speed: 1, dashCd: 1 })
  Object.assign(pilot.dir, { x: 0, y: 0, z: -1 })
  Object.assign(juice, { shake: 0, recoil: 0, kick: 0 })
}

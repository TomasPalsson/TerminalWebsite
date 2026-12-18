import { groundAt } from '../terrain'
import { TOLT_SPEED } from './horsesWander'

/** Metres a second the model's walk covers when its clip runs at its own speed, at the size it is baked: what is used until a horse's own stride has been measured (horsesStride.ts) */
export const WALK_COVERS = 0.9
/** Above this the clip no longer keeps up stride for stride: a tolting horse reaches further, it does not only step faster */
const FULL_PACE = 1.4
/** Below this it is standing, whatever small drift it has */
export const MOVING = 0.12

export const smooth = (lo: number, hi: number, v: number) => {
  const k = Math.min(1, Math.max(0, (v - lo) / (hi - lo)))
  return k * k * (3 - 2 * k)
}

/** Which clip a horse going this fast is in. The tolt is the walk's own four beats, quicker: there is no other clip to it. */
export function clipFor(speed: number, playing: string | null): 'stand' | 'walk' {
  // A little slack either side, so one that hovers about the line does not flicker
  return speed > (playing === 'walk' ? MOVING * 0.6 : MOVING) ? 'walk' : 'stand'
}

/** How fast the walk clip runs for a speed over the ground and a horse of this size, so the hooves hold their ground */
export function paceFor(speed: number, scale = 1, covers = WALK_COVERS): number {
  const v = Math.max(0, speed) / scale
  const strides = v <= FULL_PACE ? v : FULL_PACE + (v - FULL_PACE) * 0.6
  return strides / covers
}

/**
 * How much further than the clip's own step the legs must swing at this speed for the hooves to hold their ground:
 * 1 while the clip keeps up stride for stride, more once the horse outruns it.
 */
export function reachFor(speed: number, scale = 1): number {
  const v = Math.max(0, speed) / scale
  return v <= FULL_PACE ? 1 : v / (FULL_PACE + (v - FULL_PACE) * 0.6)
}

/** How far the body sinks as the legs reach: a leg swung further from the vertical stands lower, by so much a unit of reach */
export const REACH_SINKS = 0.07

/** 0 at a walk, 1 at a full tolt */
export const collected = (speed: number) => smooth(1.6, TOLT_SPEED * 0.85, speed)

export type Footing = { y: number; pitch: number; roll: number }

/** Where the ground is under the four corners of a horse, as a height and the lean it gives the body */
export function footing(x: number, z: number, heading: number, out: Footing, ground: (x: number, z: number) => number = groundAt): Footing {
  const [s, c] = [Math.sin(heading), Math.cos(heading)]
  const at = (fx: number, fz: number) => ground(x + c * fx + s * fz, z - s * fx + c * fz)
  const [front, hind, left, right] = [at(0, 0.5), at(0, -0.5), at(0.17, 0), at(-0.17, 0)]
  out.y = (front + hind + left + right) / 4
  out.pitch = Math.atan2(hind - front, 1)
  out.roll = Math.atan2(left - right, 0.34)
  return out
}

/** How far it leans into a turn at this speed */
export const bank = (speed: number, turn: number) => Math.atan((speed * turn) / 9.81)

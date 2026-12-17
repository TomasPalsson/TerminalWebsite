import { PLACES } from '../terrain'

/** Where the fire is: the middle of the place, on level ground */
export const FIRE = PLACES.campfire
/** Which way the wind carries sparks and smoke, metres a second at most (x, z) */
export const WIND: [number, number] = [0.55, 0.2]

/** Seats: angle from due south round the fire, how far out they sit, and which way the log lies */
export const SEAT_ANGLES = [-1.18, -0.06, 1.14]
export const SEAT_RADIUS = [1.98, 1.92, 2.0]
export const SEAT_EYES = 1.05
export const LOG_LENGTH = 1.5
export const LOG_RADIUS = 0.2

/** Centre of seat `i` relative to the fire, and the turn (about y) that lays a log along x onto the circle */
export function seatAt(i: number): { x: number; z: number; turn: number } {
  const [s, r] = [SEAT_ANGLES[i], SEAT_RADIUS[i]]
  return { x: Math.sin(s) * r, z: Math.cos(s) * r, turn: s + (i === 1 ? 0.07 : i === 0 ? -0.05 : 0.04) }
}

/** What has been done at the fire, in the shared clock of `worldUniforms.uTime` */
export const fireState = { flareAt: -1e9, steamAt: -1e9, logAt: 1e9 }

/** Flames never burn evenly: two slow swells and a quick crackle on top, about 0.75 to 1.1 */
export const flicker = (t: number) => 0.9 + 0.09 * Math.sin(t * 9.7) * Math.sin(t * 3.1 + 1) + 0.05 * Math.sin(t * 23.3 + Math.sin(t * 5.1) * 2) - 0.04

/** A fresh log: the fire jumps to full in under half a second, then settles over some seconds */
export function flareEnvelope(since: number): number {
  if (since < 0) return 0
  return since < 0.4 ? since / 0.4 : Math.exp(-(since - 0.4) / 4.5)
}

/** The kettle steams a little all the time, and a lot once it is asked to whistle */
export function steamLevel(since: number): number {
  const idle = 0.3
  if (since < 0) return idle
  const rise = Math.min(1, since / 0.4)
  return idle + (1 - idle) * rise * Math.exp(-Math.max(0, since - 3.2) / 2.5)
}

/** How bright the fire is at time `t`, 1 when calm */
export const fireLevel = (t: number) => flicker(t) * (1 + 0.8 * flareEnvelope(t - fireState.flareAt))

/** Crackles reach this far, metres */
export const HEARD = 14

/** Gain of a crackle heard from this far: loud close up, falling away, nothing past `HEARD` */
export function crackleGain(distance: number): number {
  if (!(distance < HEARD)) return 0
  const k = 1 - Math.max(0, distance) / HEARD
  return k * k
}

/** Seconds to the next crackle, from a random number in 0..1: mostly short, now and then a long hush */
export const nextCrackleDelay = (random: number) => 0.5 + random * random * 5.5

/** Pan between -1 and 1 for a sound at `dx, dz` from the listener, who looks along `yaw` (radians, 0 = north) */
export function panOf(dx: number, dz: number, yaw: number): number {
  const dist = Math.hypot(dx, dz)
  if (dist < 0.5) return 0
  // The listener's right-hand axis on the ground
  return Math.max(-1, Math.min(1, ((dx * Math.cos(yaw) - dz * Math.sin(yaw)) / dist) * 0.8))
}

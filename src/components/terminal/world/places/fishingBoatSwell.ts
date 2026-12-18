import { noise2 } from '../terrain'

/**
 * How the fishing boat rides: where she lies to her anchor, how she swings on it, and how the swell lifts and tips
 * her. The swell is the sea's own (`swell` in ../seaShader.ts: a long roll in on the shore, bent by a slow drift),
 * read here in metres. The sea is drawn flat and only shaded as if it rose and fell, so the boat is moved by a
 * modest share of it: enough to see her work, never enough to lift her waterline clear of the water.
 */

/** Where the anchor lies on the bottom: east of the pier, south of where the whale comes up */
export const ANCHOR = { x: 28, z: -66 } as const
/** Metres of chain, measured along the water, from the anchor to her stem */
export const RODE = 6
/** Stem to stern, and the widest she is */
export const LENGTH = 7.6
export const BEAM = 3.6
/** How far above her keel the water comes */
export const WATERLINE = 0.95
/** The way she heads with the wind dead ahead: north by west, out of the fjord (radians about y; 0 is +z) */
export const HEADING = Math.PI + 0.3
/** The crest of the biggest swell above still water, metres */
export const SWELL = 0.16

/** The sea's height at a point and a time, metres about still water: the two long terms of the shader's `swell` */
export function swellAt(x: number, z: number, t: number): number {
  const wide = noise2(x * 0.3025 + t * 0.22, z * 0.55 + t * 0.13)
  return SWELL * (1.1 * (wide - 0.5) + 0.6 * Math.sin(z * 0.52 + x * 0.13 + t * 0.55 + wide * 2.4))
}

/** Which way her bow points at a time: she sails slowly from side to side on her chain, never quite the same twice */
export const headingAt = (t: number) => HEADING + 0.3 * Math.sin(t * 0.083) + 0.11 * Math.sin(t * 0.031 + 1.3)

export type Ride = { x: number; y: number; z: number; yaw: number; pitch: number; roll: number }

/** How much of the sea's slope under her she takes up: a heavy boat does not follow every wave */
const GIVE = 0.75

/**
 * Where she is at a time: her middle on the water (y is how far her waterline stands above still water), her
 * heading, bow up (pitch) and starboard side up (roll), radians. The chain leads from her stem to the anchor.
 */
export function ride(t: number, out: Ride): Ride {
  const yaw = headingAt(t)
  const [fx, fz] = [Math.sin(yaw), Math.cos(yaw)]
  // She hangs back from the anchor by the chain and half her length; the chain lifts and lets her fall back a little
  const back = RODE + LENGTH / 2 + 0.25 * Math.sin(t * 0.19)
  const [x, z] = [ANCHOR.x - fx * back, ANCHOR.z - fz * back]
  const [bow, stern] = [swellAt(x + fx * 3, z + fz * 3, t), swellAt(x - fx * 3, z - fz * 3, t)]
  // Starboard is to the right of the bow: +x when she heads along +z
  const [starboard, port] = [swellAt(x + fz * 1.4, z - fx * 1.4, t), swellAt(x - fz * 1.4, z + fx * 1.4, t)]
  out.x = x
  out.z = z
  out.y = (bow + stern + starboard + port) / 4
  out.yaw = yaw
  out.pitch = Math.atan2(bow - stern, 6) * GIVE
  // A round-bilged boat rolls on a little after each sea has passed
  out.roll = Math.atan2(starboard - port, 2.8) * GIVE + 0.022 * Math.sin(t * 1.24 + 0.6 * Math.sin(t * 0.21))
  return out
}

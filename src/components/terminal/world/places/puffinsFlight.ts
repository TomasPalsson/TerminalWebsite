import { SEA_LEVEL } from '../terrain'
import { roofAt } from './puffinsLayout'

/**
 * The round a puffin flies: off its ledge and out from the face of the cliff, along it, round over the water low
 * and fast, and back in to the ledge from the other side. An oval that has the ledge at its landward end.
 */
export const LOOP = {
  /** How far out to sea the oval reaches, and how far it goes to either side, metres */
  out: 20,
  wide: 15,
  /** How far it swings out over the beach to get clear of the face before it turns along it */
  off: 1.8,
  /** How far above its ledge the bird is once it is clear of it, and how low over the water at the far end */
  climb: 0.9,
  skim: 1.3,
  /** Metres it keeps over any rock on the way, and the steepest it climbs or drops to do that (metres up for one along) */
  clear: 0.45,
  steep: 1,
} as const

export type Spot = { x: number; y: number; z: number }

/** In how many pieces the height of a round is worked out before it is flown */
export const PIECES = 120

const smoothstep = (a: number, b: number, v: number) => {
  const t = Math.min(1, Math.max(0, (v - a) / (b - a)))
  return t * t * (3 - 2 * t)
}

/** How far round the oval it is at a share `s` of the time: slower off the ledge and on to it than out over the water */
export const along = (s: number) => s - (0.35 * Math.sin(2 * Math.PI * s)) / (2 * Math.PI)

/** Where over the ground it is, a share `u` of the way round. `way` is 1 or -1: which side it goes off to. */
function over(from: Spot, u: number, way: number, out: Spot): Spot {
  const a = 2 * Math.PI * u
  const ends = Math.min(u, 1 - u)
  out.x = from.x - way * LOOP.wide * Math.sin(a)
  out.z = from.z - (LOOP.out / 2) * (1 - Math.cos(a)) + (ends < 0.12 ? LOOP.off * Math.sin((Math.PI * ends) / 0.12) ** 2 : 0)
  return out
}

/** Metres round, near enough: what its speed is reckoned from */
export const LOOP_LENGTH = Math.PI * (3 * (LOOP.wide + LOOP.out / 2) - Math.sqrt((3 * LOOP.wide + LOOP.out / 2) * (LOOP.wide + (3 * LOOP.out) / 2)))

const AT: Spot = { x: 0, y: 0, z: 0 }

/**
 * How high a bird from `from` flies at each of `PIECES` even steps round, written into `heights` (which is one
 * longer): up off the ledge, down to skim the water at the far end, and over any rock in the way, which it starts
 * to climb for in good time. Worked out once, when it takes off.
 */
export function chart(from: Spot, way: number, heights: Float32Array): Float32Array {
  for (let k = 0; k <= PIECES; k++) {
    const u = k / PIECES
    const high = from.y + LOOP.climb * smoothstep(0, 0.05, Math.min(u, 1 - u))
    const y = high + (SEA_LEVEL + LOOP.skim - high) * smoothstep(0.1, 0.9, Math.sin(Math.PI * u) ** 2)
    over(from, u, way, AT)
    heights[k] = Math.max(y, roofAt(AT.x, AT.z) + LOOP.clear)
  }
  // No steeper than it can fly: what is high ahead lifts what comes before it, and after
  const rise = (LOOP.steep * LOOP_LENGTH) / PIECES
  for (let k = 1; k <= PIECES; k++) heights[k] = Math.max(heights[k], heights[k - 1] - rise)
  for (let k = PIECES - 1; k >= 0; k--) heights[k] = Math.max(heights[k], heights[k + 1] - rise)
  heights[0] = heights[PIECES] = from.y
  return heights
}

/** Where a bird that left `from` is at a share `s` (0..1) of the time its round takes, by the heights `chart` gave it */
export function flightAt(from: Spot, s: number, way: number, heights: Float32Array, out: Spot): Spot {
  const u = along(Math.min(1, Math.max(0, s)))
  over(from, u, way, out)
  const k = Math.min(PIECES - 1, Math.floor(u * PIECES))
  const part = u * PIECES - k
  out.y = heights[k] + (heights[k + 1] - heights[k]) * part
  return out
}

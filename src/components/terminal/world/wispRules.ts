import type { HiddenLight } from './lightHunt'

/**
 * Where a hidden light hangs this moment and whether it is caught, by the way it has to be won. Plain numbers in,
 * plain numbers out, so the little state machines of the challenges can be tested without a world.
 */

/** Close enough to catch on foot, in metres along the ground, and at most this far above or below the eyes */
export const CATCH = 2.1
export const REACH_UP = 1.9
/** How far down the hill the light rides along before it races off home, in metres */
export const RIDE = 16
/** How near the light the sledge has to come for it to come along, in metres */
export const BOARD = 10
/**
 * A rider who steers wide of a light waiting beside the run still takes it along from this far: it flies across to
 * the sledge over `GLIDE` seconds rather than appearing in front of it
 */
export const BOARD_WIDE = 15
export const GLIDE = 1.2
/** From how far the geyser's light can be seen thrown up, in metres */
export const WITNESS = 25
/** How near the star-hill light the telescope has to be used, metres, and how long it takes to come down, seconds */
export const STARGAZE = 14
export const DESCENT = 4.5
/** How high over its spot the star-hill light waits, metres */
export const ALOFT = 12
/** How many cracks free the light under the ice, how near a jump has to land to crack it (metres), and how long it takes to rise out (seconds) */
export const CRACKS = 3
export const STAMP = 2.6
export const RISE = 1.4
/** A jump that lands further than `STAMP` but within this many metres is a near miss: the walker is told to come closer */
export const NEAR_MISS = 9

export type Point = { x: number; y: number; z: number }

/** What the world is doing, as a light needs to know it */
export type Moment = {
  /** The walker's eyes, and which way they look along the ground (a unit vector) */
  eye: Point
  ahead: { x: number; z: number }
  sledging: boolean
  /** Seconds since the telescope was last looked through (Infinity: never) */
  telescope: number
  /** The geyser burst between the last frame and this one */
  erupted: boolean
  /** The walker came down from a jump between the last frame and this one */
  landed: boolean
  dt: number
}

/**
 * What a light remembers between frames; `cracks` is also counted up by snowballs that hit the ice over it; `misses`:
 * jumps that landed near but not near enough; `board`: how far across to the sledge it has flown (1: riding with it)
 */
export type Memory = { rideFrom: { x: number; z: number } | null; board: number; descent: number; cracks: number; rise: number; misses: number }
export const newMemory = (): Memory => ({ rideFrom: null, board: 0, descent: 0, cracks: 0, rise: 0, misses: 0 })

const flat = (a: { x: number; z: number }, b: { x: number; z: number }) => Math.hypot(a.x - b.x, a.z - b.z)

/** Where the sledge-riding light goes: a little ahead of the rider, above the snow; on its way there from `rest` while `k` is under 1 */
function riding(rest: Point, m: Moment, k: number, out: Point) {
  const s = k * k * (3 - 2 * k)
  out.x = rest.x + (m.eye.x + m.ahead.x * 5 - rest.x) * s
  out.y = rest.y + (m.eye.y + 0.1 - rest.y) * s
  out.z = rest.z + (m.eye.z + m.ahead.z * 5 - rest.z) * s
}

/** In front of the walker's face, for the light that comes down from the stars */
function arriving(rest: Point, m: Moment, k: number, out: Point) {
  const to = { x: m.eye.x + m.ahead.x * 1.2, y: m.eye.y - 0.1, z: m.eye.z + m.ahead.z * 1.2 }
  const s = k * k * (3 - 2 * k)
  out.x = rest.x + (to.x - rest.x) * s
  out.y = rest.y + ALOFT + (to.y - rest.y - ALOFT) * s
  out.z = rest.z + (to.z - rest.z) * s
}

/**
 * Moves the light on by a frame: writes where it hangs to `out` (before any bobbing) and answers whether it has
 * been won now. `rest` is its spot, `ground + up` over its x and z.
 */
export function stepWisp(light: HiddenLight, rest: Point, m: Moment, memory: Memory, out: Point): boolean {
  out.x = rest.x
  out.y = rest.y
  out.z = rest.z
  switch (light.challenge) {
    case 'walk':
      // Not from the pier's boards over one under them
      return flat(m.eye, rest) < CATCH && Math.abs(m.eye.y - rest.y) < REACH_UP
    case 'snowball':
      // Only a snowball brings it down (see `useTarget` in HiddenLights)
      return false
    case 'geyser':
      return m.erupted && flat(m.eye, rest) < WITNESS
    case 'sledge':
      return sledge(rest, m, memory, out)
    case 'stars':
      return stars(rest, m, memory, out)
    case 'ice':
      return ice(rest, m, memory, out)
  }
}

function ice(rest: Point, m: Moment, memory: Memory, out: Point): boolean {
  const off = flat(m.eye, rest)
  if (m.landed && off < STAMP) memory.cracks += 1
  else if (m.landed && off < NEAR_MISS && memory.cracks < CRACKS) memory.misses += 1
  if (memory.cracks < CRACKS) return false
  // Out through the broken ice, up to where one could take it
  memory.rise = Math.min(1, memory.rise + m.dt / RISE)
  out.y = rest.y + memory.rise * memory.rise * 1.3
  return memory.rise >= 1
}

function sledge(rest: Point, m: Moment, memory: Memory, out: Point): boolean {
  if (!m.sledging) {
    // A ride too short to satisfy it: back to wait by the sledge
    memory.rideFrom = null
    return false
  }
  if (!memory.rideFrom) {
    const off = flat(m.eye, rest)
    if (off >= BOARD_WIDE) return false
    memory.rideFrom = { x: m.eye.x, z: m.eye.z }
    // From near it is with the sledge at once; from wide it flies across
    memory.board = off < BOARD ? 1 : 0
  }
  memory.board = Math.min(1, memory.board + m.dt / GLIDE)
  riding(rest, m, memory.board, out)
  // Far enough down the hill it races off ahead and home
  return flat(m.eye, memory.rideFrom) >= RIDE
}

function stars(rest: Point, m: Moment, memory: Memory, out: Point): boolean {
  const called = m.telescope < 60 && flat(m.eye, rest) < STARGAZE
  if (called || memory.descent > 0) memory.descent = Math.min(1, memory.descent + m.dt / DESCENT)
  if (memory.descent <= 0) {
    out.y = rest.y + ALOFT
    return false
  }
  arriving(rest, m, memory.descent, out)
  return memory.descent >= 1
}

/** How far a light flies on its way home (metres along the ground), and how high it climbs by the end */
export const AWAY = 110
export const CLIMB = 50

/**
 * Where a caught light is `k` (0 … 1) of the way home: off along `dir` (a unit vector along the ground, the way the
 * walker looks) and up towards the aurora, winding as it goes, low enough that eyes looking ahead keep it in sight
 * most of the way. Writes to `out`.
 */
export function homeward(from: Point, dir: { x: number; z: number }, k: number, out: Point) {
  const d = AWAY * k * k
  const wind = Math.sin(k * 9) * (1.2 + 6 * k)
  out.x = from.x + dir.x * d + dir.z * wind
  out.z = from.z + dir.z * d - dir.x * wind
  out.y = from.y + 0.22 * d + 1.5 * k + (CLIMB - 0.22 * AWAY - 1.5) * k ** 4 + Math.cos(k * 9) * (0.4 + 2 * k) - 0.4
}

import type { Quality } from '../quality'
import { WIND } from './heath'

/**
 * What the sky and the weather are doing at a given second of the visit. Everything here is worked out from the time
 * alone, so a photograph or a test can ask for any moment and get the same night.
 *
 * The aurora lives through a substorm every `SUBSTORM.every` seconds: a quiet arc low in the north that slowly
 * brightens and creeps south, a breakup in which rayed curtains fold and race overhead to a corona, and a recovery
 * of pulsating patches. The weather turns more slowly and out of step with it: a calm clear spell with ice in the
 * air, a veil of high cloud, then wind and a snow shower that comes down the fjord and passes.
 */

/** Photographs and tests move the sky's clock by `offset` seconds, or stop it at the second `held` */
export const skyClock: { offset: number; held: number | null } = { offset: 0, held: null }

/** Seconds of the cycle somebody steps out into: the arc is up and the first breakup twenty seconds off */
export const STEPPING_OUT = 56

/** Seconds into a substorm at which each thing begins */
export const SUBSTORM = { every: 190, onset: 78, wane: 128, patches: 150 } as const

/** Seconds into a turn of the weather at which each thing begins, and how the shower travels (metres, metres a second) */
export const WEATHER = { every: 285, shower: { from: 195, start: -420, speed: 10, half: 130 } } as const

const clamp01 = (x: number) => Math.min(1, Math.max(0, x))

export function smooth(from: number, to: number, x: number): number {
  const k = clamp01((x - from) / (to - from))
  return k * k * (3 - 2 * k)
}

/** Rises from `a` to `b`, stays, and falls from `c` to `d` */
export const spell = (a: number, b: number, c: number, d: number, x: number) => smooth(a, b, x) * (1 - smooth(c, d, x))

/** A number from 0 to 1 that belongs to turn `n` */
export function dice(n: number, salt: number): number {
  const v = Math.sin(n * 127.1 + salt * 311.7) * 43758.5453
  return v - Math.floor(v)
}

export type Substorm = {
  /** The quiet arc, 0 to 1 */
  arc: number
  /** Rayed curtains breaking up, 0 to 1 */
  breakup: number
  /** Pulsating patches afterwards, 0 to 1 */
  patches: number
  /** Where the arc lies: 3.3 low in the north, 0 overhead, below 0 south of it */
  oval: number
  /** How far east the bright surge is that travels west through the curtains */
  surge: number
  /** The time the folds move by: it runs fast through a breakup */
  flow: number
  /** One number for everybody else: 0.1 a quiet arc, 0.3 patches, 1 the height of a breakup */
  activity: number
}

/** Seconds the folds gain on the clock in one breakup */
const HURRY = 60

/** Pass `out` to have it written there instead of into a new object */
export function substorm(t: number, out = {} as Substorm): Substorm {
  const { every, onset, wane, patches: late } = SUBSTORM
  const n = Math.floor(t / every)
  const u = t - n * every
  // Two in three go all the way overhead
  const strength = 0.72 + 0.28 * dice(n, 1)
  const growth = smooth(0, onset, u)
  const breakup = spell(onset, onset + 9, wane, wane + 26, u) * strength
  const patches = spell(wane - 6, late, every - 28, every - 4, u) * (0.6 + 0.4 * strength)
  const arc = 0.45 + 0.55 * growth - 0.85 * smooth(onset + 2, onset + 14, u) + 0.3 * smooth(every - 40, every, u)
  const creep = 0.6 * growth * (1 - smooth(wane, every, u))
  const reach = spell(onset + 3, onset + 20, wane + 10, every - 10, u) * strength
  out.arc = arc
  out.breakup = breakup
  out.patches = patches
  out.oval = 3.3 - creep - 3.9 * reach
  out.surge = 6 - 16 * smooth(onset, onset + 45, u)
  out.flow = t + HURRY * (n + smooth(onset, wane + 20, u))
  out.activity = clamp01(0.14 * arc + 0.92 * breakup + 0.3 * patches)
  return out
}

export type Weather = {
  /** Thin high cloud, 0 to 1 */
  veil: number
  /** How heavy the snow shower is that is somewhere about, 0 to 1 */
  shower: number
  /** Metres along the wind (from the cabin) at which the middle of the shower stands */
  front: number
  /** Ice crystals in still air, 0 to 1 */
  dust: number
  /** How hard it blows: 0.5 calm, 1 an ordinary night, over 2 in a gust */
  wind: number
}

export function weatherAt(t: number, out = {} as Weather): Weather {
  const m = Math.floor(t / WEATHER.every)
  const v = t - m * WEATHER.every
  const { from, start, speed } = WEATHER.shower
  const blow = spell(170, 200, 262, 283, v)
  out.veil = spell(140, 165, 205, 230, v) * (0.6 + 0.4 * dice(m, 2))
  out.shower = spell(from, from + 8, 277, 284, v) * (0.7 + 0.3 * dice(m, 3))
  out.front = start + (v - from) * speed
  out.dust = spell(4, 16, 80, 110, v)
  out.wind = 0.5 + blow * (0.95 + 0.5 * Math.sin(t * 0.41) + 0.3 * Math.sin(t * 1.07 + 2))
  return out
}

/** How heavy the shower is at a spot on the land, 0 to 1 */
export function showerAt(weather: Weather, x: number, z: number): number {
  const along = x * WIND[0] + z * WIND[1]
  const { half } = WEATHER.shower
  return weather.shower * smooth(half, half * 0.45, Math.abs(along - weather.front))
}

/** What each quality affords of it */
export type SkyTier = {
  /** Shooting stars that can be in the sky at once; the fireball and the satellite come on top where there are any */
  meteors: number
  /** Sheets of falling snow the shower is seen from afar by */
  sheets: number
  /** Ice crystals glittering round the walker */
  dust: number
  /** How many times the usual flakes a shower brings */
  flurry: number
}

export const SKY_TIER: Record<Quality, SkyTier> = {
  high: { meteors: 6, sheets: 3, dust: 700, flurry: 3 },
  medium: { meteors: 5, sheets: 3, dust: 500, flurry: 3 },
  low: { meteors: 3, sheets: 2, dust: 260, flurry: 2.5 },
  minimal: { meteors: 0, sheets: 0, dust: 0, flurry: 2 },
}

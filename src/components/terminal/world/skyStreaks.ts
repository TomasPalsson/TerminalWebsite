import { dice, smooth } from './skyLife'

/**
 * Things that cross the sky: shooting stars now and then (a rain of them in a storm), a rare fireball that leaves a
 * train hanging, and a satellite that takes a minute over it and goes out where it enters the earth's shadow. Each is
 * a streak between two directions, worked out from the time alone.
 */

export type Dir = [number, number, number]

export type Streak = {
  /** The far end and the head, as directions on the sky */
  tail: Dir
  head: Dir
  /** 0 a shooting star, 1 a fireball, 2 the train it leaves, 3 a satellite */
  kind: 0 | 1 | 2 | 3
  /** How bright, 0 to 1 */
  glow: number
  /** Half its width, radians */
  width: number
}

/** Shooting stars fan out from here, as a shower's do: high in the south-east */
export const RADIANT: Dir = [0.42, 0.74, 0.52]
/** Nothing is drawn lower than this (radians above the horizon): the far mountains are painted on the sky */
export const FLOOR = 0.3

const dot = (a: Dir, b: Dir) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2]

function dirOf(az: number, el: number, out: Dir): Dir {
  out[0] = Math.sin(az) * Math.cos(el)
  out[1] = Math.sin(el)
  out[2] = -Math.cos(az) * Math.cos(el)
  return out
}

function unit(a: Dir): Dir {
  const l = Math.hypot(a[0], a[1], a[2]) || 1
  a[0] /= l
  a[1] /= l
  a[2] /= l
  return a
}

/** From `a` towards `b` round the sky, written to `out`; past 1 it carries on beyond `b` */
export function along(a: Dir, b: Dir, k: number, out: Dir): Dir {
  const angle = Math.acos(Math.min(1, Math.max(-1, dot(a, b))))
  const s = Math.sin(angle)
  const near = angle < 1e-5
  const p = near ? 1 : Math.sin((1 - k) * angle) / s
  const q = near ? 0 : Math.sin(k * angle) / s
  for (let i = 0; i < 3; i++) out[i] = a[i] * p + b[i] * q
  return out
}

/** A streak's two ends, kept until its slot starts another */
type Path = { key: number; from: Dir; to: Dir }
const newPath = (): Path => ({ key: NaN, from: [0, 1, 0], to: [0, 1, 0] })

/** Where the streak `key` starts and ends: away from the radiant, longer the further from it, never under the floor */
function path(held: Path, key: number, salt: number, reach: number): Path {
  if (held.key === key) return held
  held.key = key
  const from = dirOf((dice(key, salt) - 0.5) * 6.283, FLOOR + 0.3 + dice(key, salt + 1) * 0.7, held.from)
  const { to } = held
  to[0] = from[0] - RADIANT[0]
  to[1] = from[1] - RADIANT[1] - 0.25
  to[2] = from[2] - RADIANT[2]
  unit(to)
  const far = reach * (0.4 + Math.sqrt(1 - dot(from, RADIANT) ** 2))
  for (let i = 0; i < 3; i++) to[i] = from[i] + to[i] * far
  unit(to)
  if (to[1] < Math.sin(FLOOR)) {
    const flat = Math.cos(FLOOR) / (Math.hypot(to[0], to[2]) || 1)
    to[0] *= flat
    to[1] = Math.sin(FLOOR)
    to[2] *= flat
  }
  return held
}

/** A streak to be filled in: the caller keeps as many as it can draw */
export const blankStreak = (): Streak => ({ tail: [0, 1, 0], head: [0, 1, 0], kind: 0, glow: 0, width: 0 })

/** Seconds between the shooting stars of slot `i`, on a quiet night and in a storm */
export const meteorEvery = (slot: number, storm: boolean) => (storm ? 1.7 + slot * 0.45 : 17 + slot * 12)

const METEOR_PATHS = Array.from({ length: 8 }, newPath)

/** Fills `out` with the shooting star slot `i` is showing at `t`, if any. A quiet night uses only the first two slots. */
export function meteor(t: number, slot: number, storm: boolean, out: Streak): boolean {
  if (!storm && slot > 1) return false
  const every = meteorEvery(slot, storm)
  const last = 0.45 + 0.35 * dice(slot, 9)
  const n = Math.floor(t / every + slot * 0.37)
  const begins = (n - slot * 0.37 + dice(n, slot + 20) * (1 - last / every)) * every
  const k = (t - begins) / last
  if (k < 0 || k > 1) return false
  const { from, to } = path(METEOR_PATHS[slot % METEOR_PATHS.length], n * 7 + slot + (storm ? 0.5 : 0), 30, 0.3)
  along(from, to, Math.max(0, k - 0.45), out.tail)
  along(from, to, k, out.head)
  out.kind = 0
  out.glow = Math.sin(k * Math.PI) * (0.5 + 0.5 * dice(n, slot + 40))
  out.width = 0.0042
  return true
}

export const FIREBALL = { every: 140, flight: 1.7, train: 7 } as const
const FIREBALL_PATH = newPath()

/** The fireball and the train it leaves hanging: fills `wake` and `ball`, and says how many of the two there are (0, 1: only the train, 2) */
export function fireball(t: number, wake: Streak, ball: Streak): number {
  const { every, flight, train } = FIREBALL
  const n = Math.floor(t / every)
  const since = t - (n + 0.15 + 0.7 * dice(n, 5)) * every
  if (since < 0 || since > flight + train) return 0
  const { from, to } = path(FIREBALL_PATH, n, 60, 0.75)
  const k = Math.min(1, since / flight)
  const hung = Math.max(0, since - flight * 0.4) / train
  wake.tail[0] = from[0]
  wake.tail[1] = from[1]
  wake.tail[2] = from[2]
  along(from, to, k, wake.head)
  wake.kind = 2
  wake.glow = smooth(0, 0.3, since) * (1 - hung) ** 2 * 0.5
  wake.width = 0.006 + 0.01 * hung
  if (since > flight) return 1
  along(from, to, Math.max(0, k - 0.2), ball.tail)
  along(from, to, k, ball.head)
  ball.kind = 1
  // It flares up as it breaks apart at the end
  ball.glow = smooth(0, 0.15, k) * (0.6 + 0.4 * smooth(0.7, 0.9, k)) * (1 - smooth(0.93, 1, k))
  ball.width = 0.012
  return 2
}

export const SATELLITE = { every: 170, pass: 75 } as const
const ORBIT = { key: NaN, from: [0, 1, 0] as Dir, over: [0, 1, 0] as Dir, to: [0, 1, 0] as Dir }

const orbitAt = (x: number, into: Dir) => (x < 0.5 ? along(ORBIT.from, ORBIT.over, x * 2, into) : along(ORBIT.over, ORBIT.to, x * 2 - 1, into))

/** A steady point that climbs out of one side of the sky, passes high up and goes out before it gets down again */
export function satellite(t: number, out: Streak): boolean {
  const { every, pass } = SATELLITE
  const n = Math.floor(t / every)
  const k = (t - (n + 0.1 + 0.4 * dice(n, 7)) * every) / pass
  if (k < 0 || k > 1) return false
  if (ORBIT.key !== n) {
    const az = dice(n, 8) * 6.283
    ORBIT.key = n
    dirOf(az, 0.12, ORBIT.from)
    dirOf(az + 1.57 + (dice(n, 11) - 0.5) * 1.2, 1.0 + 0.4 * dice(n, 12), ORBIT.over)
    dirOf(az + 3.14 + (dice(n, 13) - 0.5) * 0.6, 0.12, ORBIT.to)
  }
  const shadow = 0.55 + 0.3 * dice(n, 14)
  orbitAt(k - 0.0002, out.tail)
  orbitAt(k, out.head)
  out.kind = 3
  out.glow = smooth(Math.sin(FLOOR), Math.sin(FLOOR) + 0.12, out.head[1]) * (1 - smooth(shadow, shadow + 0.04, k)) * (0.45 + 0.25 * dice(n, 15))
  out.width = 0.0034
  return true
}

/** How many streaks a sky with `slots` shooting stars may have to draw at once */
export const streaksFor = (slots: number) => (slots === 0 ? 0 : slots + 3)

/** Fills `pool` (of `streaksFor(slots)`) with everything crossing the sky at `t`, and says how many there are */
export function skyEvents(t: number, slots: number, storm: boolean, pool: Streak[]): number {
  if (slots === 0) return 0
  let count = 0
  for (let i = 0; i < slots; i++) if (meteor(t, i, storm, pool[count])) count += 1
  count += fireball(t, pool[count], pool[count + 1])
  if (satellite(t, pool[count])) count += 1
  return count
}

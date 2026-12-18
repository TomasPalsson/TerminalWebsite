/**
 * How a reindeer's legs go for the speed it is moving at. The model stands; its walk and trot are made here, so that
 * a hoof on the ground stays where it was put while the body passes over it.
 */

/** Shoulder to fore hoof of the model at the size it is baked, metres; hip to hind hoof, which is shorter; shoulder to hip */
export const LEG = 0.78
export const HIND_LEG = 0.675
export const SPAN = 0.79
/** A leg swings no further from straight down than this, radians */
const FULL_REACH = 0.78

const smooth = (lo: number, hi: number, v: number) => {
  const k = Math.min(1, Math.max(0, (v - lo) / (hi - lo)))
  return k * k * (3 - 2 * k)
}

/** 0 at a walk, 1 at a trot, for an animal of this size */
export const trotOf = (speed: number, size = 1) => smooth(1.6, 3, speed / size)

/** Metres covered in one round of the four legs: a faster animal steps both longer and quicker */
export function strideOf(speed: number, size = 1): number {
  return size * (0.8 + 0.3 * (Math.max(0, speed) / size))
}

/** Share of a round each hoof spends on the ground: most of it at a walk, under half at a trot, which has air in it */
export const dutyOf = (speed: number, size = 1) => 0.62 - 0.24 * trotOf(speed, size)

/**
 * How far forward and back of straight down a leg swings, radians, so that a hoof on the ground moves back exactly
 * as fast as the body moves forward: the ground a hoof covers while down is the leg's swing, both ways.
 */
export function reachOf(speed: number, size = 1, leg = LEG): number {
  if (speed <= 0) return 0
  const covered = strideOf(speed, size) * dutyOf(speed, size)
  return Math.asin(Math.min(Math.sin(FULL_REACH), covered / (2 * leg * size)))
}

/**
 * How much lower the top of a leg rides than it would over a leg straight down, as a share of the leg: a swung leg
 * reaches less far down. For a pair of legs (the two fore, or the two hind) at `a` and `b` in their rounds: the
 * mean of those that are down, or `was` while both are in the air. The body is carried at this height over each
 * pair, so it rises over a planted leg and sinks between steps, and no hoof is pressed into the ground or held off it.
 */
export function dropOf(a: number, b: number, duty: number, reach: number, was: number): number {
  let [sum, down] = [0, 0]
  for (const phase of [a, b]) {
    const { swing, lift } = legAt(phase, duty)
    if (lift > 0) continue
    sum += 1 - Math.sqrt(1 - (swing * Math.sin(reach)) ** 2)
    down += 1
  }
  return down ? sum / down : was
}

/**
 * Where a leg is in its step for a hoof that is down `duty` of the time. `swing` runs from +1 (reaching forward) to
 * −1 while the hoof is down, then forward again through the air; `lift` is 0 on the ground and 1 mid-swing.
 */
export function legAt(phase: number, duty: number): { swing: number; lift: number } {
  const p = phase - Math.floor(phase)
  if (p < duty) return { swing: 1 - (2 * p) / duty, lift: 0 }
  const t = (p - duty) / (1 - duty)
  return { swing: -1 + 2 * t * t * (3 - 2 * t), lift: Math.sin(Math.PI * t) }
}

/** One scrape: seconds it takes, the share of it the hoof is on the snow, where it is put down and taken up (radians from straight down, forward is less), and how far the knee comes up on the way out */
const SCRAPE = { takes: 0.64, drawn: 0.42, front: -0.5, rear: -0.06, knee: 0.8 }

/**
 * A fore hoof scraping at the snow, `t` seconds in. It is put down out in front and drawn back along the ground,
 * fast at first; then picked up with the knee and carried forward again. `swing` is the turn at the shoulder,
 * `fold` that of the knee, and `lift` how far off the snow the hoof is meant to be, 0 on it … 1 at its highest.
 */
export function scrapeAt(t: number): { swing: number; fold: number; lift: number } {
  const p = t / SCRAPE.takes - Math.floor(t / SCRAPE.takes)
  if (p < SCRAPE.drawn) {
    const pulled = Math.sin(((p / SCRAPE.drawn) * Math.PI) / 2)
    return { swing: SCRAPE.front + (SCRAPE.rear - SCRAPE.front) * pulled, fold: 0, lift: 0 }
  }
  const k = (p - SCRAPE.drawn) / (1 - SCRAPE.drawn)
  // Up and forward, and set down again: the knee gives only once the hoof is coming away, or it would dig in
  const lift = Math.sin(Math.PI * k) ** 2
  return { swing: SCRAPE.rear + (SCRAPE.front - SCRAPE.rear) * smooth(0, 1, k), fold: SCRAPE.knee * lift, lift }
}

/**
 * Grazing: the neck's whole turn downward, radians; how far the head opens out again so the muzzle and not the brow
 * meets the snow; and how much the neck gives, since the model's is too short to reach the ground its hooves are on.
 */
export const GRAZE = { bend: 2.05, open: 0.75, stretch: 0.5 }

/** How the neck is held for a head at 0 (muzzle in the snow) through 0.6 (as the model stands) to 1 (head high) */
export function neckFor(head: number): { bend: number; open: number; stretch: number } {
  const k = Math.min(1, Math.max(0, head))
  const down = Math.max(0, 0.6 - k) / 0.6
  const up = Math.max(0, k - 0.6) / 0.4
  return { bend: GRAZE.bend * down - 0.1 * up, open: GRAZE.open * down - 0.3 * up, stretch: 1 + GRAZE.stretch * down }
}

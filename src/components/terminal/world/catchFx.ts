/**
 * What a catch leaves to be seen, written by the light being caught and read by `CatchFx`: a ring of light that
 * opens where it was caught, and a trail of sparks behind it all the way home.
 */
export const catchFx = {
  /** Seconds (of the frame clock) when the last light was caught, and where */
  at: -Infinity,
  x: 0,
  y: 0,
  z: 0,
  /** A light is on its way home, and where it is now */
  flying: false,
  fx: 0,
  fy: 0,
  fz: 0,
}

/** How long the ring takes to open and fade, seconds, and how far round it opens, as a share of the distance to it (about 12 degrees) */
export const RING_SECONDS = 1.3
export const RING_WIDE = 0.22

export type Ring = { radius: number; level: number }

/**
 * The ring `since` seconds after a catch seen from `far` metres, written to `out`: its radius in metres (it opens to
 * the same size on the screen from near or far) and how bright it still is (0 when gone)
 */
export function ringAt(since: number, far: number, out: Ring): Ring {
  const k = since / RING_SECONDS
  out.radius = Math.max(0.05, far * RING_WIDE * (1 - (1 - Math.min(1, Math.max(0, k))) ** 3))
  out.level = since < 0 || k >= 1 ? 0 : (1 - k) ** 2 * Math.min(1, since / 0.06)
  return out
}

/** How many sparks the trail keeps, how long each lives (seconds) and how often one is shed */
export const SPARKS = 72
export const SPARK_LIFE = 1.8
export const SPARK_EVERY = 1 / 30

/** How bright a spark is `age` seconds after it was shed: a quick flare, then a long fade */
export const sparkLevel = (age: number) => (age < 0 || age >= SPARK_LIFE ? 0 : Math.min(1, age / 0.08) * (1 - age / SPARK_LIFE) ** 1.5)

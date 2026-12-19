/**
 * What a catch leaves to be seen, written by the light being caught and read by `CatchFx`: a ring of light that
 * opens where it was caught, a bright head and a long trail of sparks all the way home, and a burst with a wide ring
 * up in the sky where it arrives, so its way can be followed from where the walker stands.
 */
export const catchFx = {
  /** Seconds (of the frame clock) when the last light was caught, and where */
  at: -Infinity,
  x: 0,
  y: 0,
  z: 0,
  /** A light is on its way home, and where it is now (where it arrived, once home) */
  flying: false,
  fx: 0,
  fy: 0,
  fz: 0,
  /** Seconds (of the frame clock) when it reached the sky, at `fx`, `fy`, `fz` */
  home: -Infinity,
}

/** How long the ring takes to open and fade, seconds, and how far round it opens, as a share of the distance to it (about 12 degrees) */
export const RING_SECONDS = 1.3
export const RING_WIDE = 0.22
/** The ring where it arrives in the sky: slower, and a little wider on the screen (about 15 degrees) */
export const HOME_SECONDS = 2.6
export const HOME_WIDE = 0.26

export type Ring = { radius: number; level: number }

/**
 * The ring `since` seconds after a catch seen from `far` metres, written to `out`: its radius in metres (it opens to
 * the same size on the screen from near or far) and how bright it still is (0 when gone)
 */
export function ringAt(since: number, far: number, out: Ring, seconds = RING_SECONDS, wide = RING_WIDE): Ring {
  const k = since / seconds
  out.radius = Math.max(0.05, far * wide * (1 - (1 - Math.min(1, Math.max(0, k))) ** 3))
  out.level = since < 0 || k >= 1 ? 0 : (1 - k) ** 2 * Math.min(1, since / 0.06)
  return out
}

/** How many sparks the trail keeps, how long each lives (seconds) and how often one is shed */
export const SPARKS = 192
export const SPARK_LIFE = 3.6
export const SPARK_EVERY = 1 / 40
/** At most this many are shed in one frame, spaced along the way the light came, so a slow frame leaves no gap */
export const SHED_MOST = 6
/** Sparks thrown out where it arrives, and how fast they fly apart (metres a second) */
export const BURST = 32
export const BURST_SPEED = 9

/** How bright a spark is `age` seconds after it was shed: a quick flare, then a long fade */
export const sparkLevel = (age: number) => (age < 0 || age >= SPARK_LIFE ? 0 : Math.min(1, age / 0.08) * (1 - age / SPARK_LIFE) ** 1.5)

/** How many sparks are due this frame, `late` seconds after the next was due (negative: none yet) */
export const sparksDue = (late: number) => (late < 0 ? 0 : Math.min(SHED_MOST, Math.floor(late / SPARK_EVERY) + 1))

/** Pixels across the flying light's head from `far` metres: never smaller than a bright bead, however far it has gone */
export const headPixels = (far: number) => Math.min(48, Math.max(14, 600 / Math.max(1, far)))

/**
 * The gate bell's clockwork, with nothing drawn in it: how it swings after a pull on the rope, when its clapper
 * meets the rim, and when it rings by itself. The world outside has no clock of its own (it is always night), so
 * the hour is the visitor's: when theirs turns over while they are out here, the bell tolls once.
 */

/** Seconds a pull keeps it moving */
export const RINGING = 16
/** Seconds between two strokes of a bell this size left to swing */
export const STROKE = 1.9

/** Radians the bell has swung, `seconds` after it was pulled: wide and slow, dying away */
export const swing = (seconds: number) => (seconds < 0 || seconds > RINGING ? 0 : 0.5 * Math.exp(-seconds / 3.2) * Math.sin((seconds * Math.PI) / STROKE))

/**
 * The strokes of one pull, loudest first: the clapper meets the rim on the pull and then every `STROKE` seconds,
 * each softer than the last, until the bell swings too little for it to reach.
 */
export function strokes(): { at: number; strength: number }[] {
  const out: { at: number; strength: number }[] = []
  for (let at = 0; Math.exp(-at / 3.2) > 0.18; at += STROKE) out.push({ at, strength: Math.exp(-at / 3.2) })
  return out
}

/** Whether an hour began between two moments (milliseconds since 1970, as `Date.now` gives them) */
export function hourTurned(before: number, now: number): boolean {
  const HOUR = 3600_000
  return now > before && now - before < HOUR && Math.floor(now / HOUR) !== Math.floor(before / HOUR)
}

/**
 * The two feel systems that live outside the simulation: the kill streak, and slow motion.
 * Both are module-level so the frame loop can touch them without React re-rendering.
 */

/** Seconds without a kill before the streak breaks */
export const STREAK_WINDOW = 2.5
/** Streak counts that get a shout */
export const MILESTONES = [25, 50, 100, 200, 400, 800, 1600]
/** Hitstops closer together than this are dropped: back-to-back freezes read as lag, not punch */
const HITSTOP_GAP = 0.45
/** The last stretch of a long slow-down eases back to full speed instead of snapping; a hitstop just snaps */
const EASE_OUT = 0.15

export const streak = { n: 0, left: 0 }
/** `rate` is this frame's game speed, for the clocks outside the simulation (effects, creature wiggle) */
export const slowmo = { left: 0, scale: 1, ease: 0, sinceStop: 99, rate: 1 }

/** Counts one kill; returns the milestone it just reached, or 0 */
export function addKill(s = streak): number {
  s.n += 1
  s.left = STREAK_WINDOW
  return MILESTONES.includes(s.n) ? s.n : 0
}

/** Slows game time to `scale` for `seconds` of real time; the stronger slow-down wins */
export function slow(seconds: number, scale: number, s = slowmo) {
  if (s.left <= 0 || scale < s.scale) Object.assign(s, { left: seconds, scale, ease: seconds > 0.3 ? EASE_OUT : 0 })
  else if (scale === s.scale) s.left = Math.max(s.left, seconds)
}

/** A near-freeze of a few frames, at most one per HITSTOP_GAP */
export function hitstop(seconds: number, s = slowmo) {
  if (s.sinceStop < HITSTOP_GAP) return
  s.sinceStop = 0
  slow(seconds, 0.05, s)
}

/** Advances both by real seconds; returns how fast game time runs this frame (0..1) */
export function tickFeel(real: number, st = streak, s = slowmo): number {
  st.left -= real
  if (st.left <= 0) Object.assign(st, { n: 0, left: 0 })
  s.sinceStop += real
  const k = s.left <= 0 ? 0 : s.ease > 0 ? Math.min(1, s.left / s.ease) : 1
  s.left -= real
  s.rate = 1 + (s.scale - 1) * k
  return s.rate
}

export function resetFeel() {
  Object.assign(streak, { n: 0, left: 0 })
  Object.assign(slowmo, { left: 0, scale: 1, ease: 0, sinceStop: 99, rate: 1 })
}

/** Seconds between kills that still count as one multi-kill chain */
export const COMBO_GAP = 0.3
const combo = { n: 0, at: -99 }

/** Counts a kill at `now` seconds; returns how many kills landed within COMBO_GAP of each other (1 = a lone kill) */
export function bumpCombo(now: number): number {
  combo.n = now - combo.at <= COMBO_GAP ? combo.n + 1 : 1
  combo.at = now
  return combo.n
}

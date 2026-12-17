/** What the hidden people do, as plain functions of time so it can be tested without a screen */

export const WINDOWS = 9

/** Seconds after the knock at which each of the three knocks lands */
export const KNOCKS = [0, 0.5, 0.98]
const FIRST_DARK = 1.9
const GAP = 0.3
const FADE = 0.2
const HUSH = 2.2
const RELIGHT_GAP = 0.42
/** The order the windows go dark in: jumping about, as if they scurried */
export const ORDER = [2, 5, 0, 7, 3, 8, 1, 6, 4]

const lastDark = FIRST_DARK + (WINDOWS - 1) * GAP
export const WHISPER_AT = FIRST_DARK + 0.5
export const GIGGLE_AT = lastDark + 0.2
const firstLight = lastDark + HUSH

/** Seconds from the knock until the last window is lit again */
export const KNOCK_LENGTH = firstLight + (WINDOWS - 1) * RELIGHT_GAP + 0.6

const ramp = (t: number, from: number, length: number) => Math.min(1, Math.max(0, (t - from) / length))

/** Seconds after the knock at which window `win` (0-based) is lit again */
export const relightAt = (win: number) => firstLight + ORDER.indexOf(win) * RELIGHT_GAP

/** How bright a window is, `since` seconds after the knock: lit, going dark one after another, dark, lighting up one by one */
export function windowLevel(since: number, win: number): number {
  if (since < 0 || since > KNOCK_LENGTH) return 1
  const darkAt = FIRST_DARK + ORDER.indexOf(win) * GAP
  const out = 1 - ramp(since, darkAt, FADE)
  return Math.min(out + ramp(since, relightAt(win), 0.45), 1)
}

/** The tiny things left on the stone, one after another: the coin first */
export const GIFTS = ['a coin', 'an acorn', 'a key', 'a feather', 'a button', 'a pearl'] as const

/** none, just left and watched, or left and then looked away from */
export type GiftState = { item: number; phase: 'none' | 'seen' | 'away' }

export const noGift: GiftState = { item: 0, phase: 'none' }
export const leaveGift = (): GiftState => ({ item: 0, phase: 'seen' })

/** Where the eyes are, as the cosine of the angle off the stone, and how far: looking at it, away from it, or in between */
export function gazeAt(cosine: number, distance: number): 'at' | 'away' | 'between' {
  if (cosine > 0.88 && distance < 7) return 'at'
  return cosine < 0.35 || distance > 9 ? 'away' : 'between'
}

/** The gift only changes behind your back: look away, then back, and it is something else */
export function stepGift(state: GiftState, gaze: 'at' | 'away' | 'between'): { state: GiftState; changed: boolean } {
  if (state.phase === 'seen' && gaze === 'away') return { state: { ...state, phase: 'away' }, changed: false }
  if (state.phase === 'away' && gaze === 'at') return { state: { item: (state.item + 1) % GIFTS.length, phase: 'seen' }, changed: true }
  return { state, changed: false }
}

/** Pentatonic, so any mushrooms touched in any order make music */
export const NOTES = [392, 440, 523.25, 587.33, 659.25]

/** How long a swung bell keeps ringing, in seconds */
export const BELL_SECONDS = 2.4

/** Swing of the bell, `since` seconds after it was rung: dies away */
export const bellSwing = (since: number) => (since < 0 || since > BELL_SECONDS ? 0 : 0.5 * Math.exp(-since * 1.6))

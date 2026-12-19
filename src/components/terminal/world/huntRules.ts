/**
 * The rules of the light hunt that need no world: how warm a searcher is, which note a catch rings, and what the
 * terminal says at the start and at the end. Kept apart so they can be tested without a browser.
 */

/** Within this many metres of a light it is warmer and colder */
export const NEAR = 25
/** Seconds without a find before the needle comes to show the way from afar: searching comes first */
export const NEEDLE_AFTER = 75

/** Whether the needle is out, `seconds` after the last light went home (or the trip began) */
export const needleOut = (seconds: number) => seconds >= NEEDLE_AFTER

/** Seconds between the glints by which a light far off gives itself away, and how long one swells and fades */
export const GLINT_EVERY = 6.5
export const GLINT_LONG = 1.8

/** How much a glint shows to eyes looking `facing` (the cosine of the angle off the light): only to one looking roughly its way */
export const glintSeen = (facing: number) => Math.min(1, Math.max(0, (facing - 0.55) / 0.35))

/**
 * How brightly a light shows, 0 … 1, from `metres` away when it shows itself fully within `reveal` metres: nothing
 * from afar but a soft glint now and then to whoever looks its way (`facing`, the cosine of the angle off it), faint
 * at the edge of `reveal`, whole when near; `called` (0 … 1, the church bell's pillar) shows it whatever the distance.
 */
export function glowAt(metres: number, reveal: number, t: number, called = 0, facing = 1): number {
  const k = Math.min(1, Math.max(0, (reveal - metres) / (reveal * 0.65)))
  const near = k * k * (3 - 2 * k)
  // A glint: a soft swell once a cycle that is seen to twice the distance, faintly
  const phase = (((t % GLINT_EVERY) + GLINT_EVERY) % GLINT_EVERY) / GLINT_LONG
  const reach = Math.min(1, Math.max(0, (reveal * 2 - metres) / reveal))
  const glint = phase < 1 ? Math.sin(phase * Math.PI) ** 2 * 0.42 * reach * glintSeen(facing) : 0
  return Math.min(1, Math.max(near, glint, called))
}

/** How close the nearest light still out there is: 0 out of range … 1 right on it */
export function warmth(metres: number): number {
  const k = Math.min(1, Math.max(0, (NEAR - metres) / (NEAR - 2)))
  return k * k
}

/** Warmths from which it is hot (within about 7 m of a light) and warmer (about 11 m): a light shows itself from 12 m or more, so hot means it is in plain sight */
export const HOT = 0.6
export const WARMER = 0.35

/** The word for a warmth, as the hunt's own game of hot and cold has it */
export function warmthWord(w: number): string {
  if (w <= 0) return 'cold'
  if (w < 0.12) return 'cool'
  if (w < WARMER) return 'warm'
  if (w < HOT) return 'warmer'
  return 'hot'
}

/** Seconds between two faint pings: slow at the edge of the range, quick when close; never out of range */
export const pingEvery = (w: number) => (w <= 0 ? Infinity : 2.6 - 2.2 * w)

/** The pitch of a ping, Hz: A5 at the edge of the range, an octave up right on a light, so nearer is plainly higher */
export const pingPitch = (w: number) => 880 * 2 ** Math.min(1, Math.max(0, w))

/** A major pentatonic scale from G4 upwards: the n-th light home (1-based) rings the n-th note, so twelve climb */
const STEPS = [0, 2, 4, 7, 9]
export function noteOf(n: number): number {
  const i = Math.max(0, n - 1)
  const semis = Math.floor(i / STEPS.length) * 12 + STEPS[i % STEPS.length]
  return 392 * 2 ** (semis / 12)
}

/** "18 min", "1 h 05 min", "40 s": how long the hunt took, read aloud */
export function duration(seconds: number): string {
  const s = Math.max(0, Math.round(seconds))
  if (s < 60) return `${s} s`
  const m = Math.round(s / 60)
  if (m < 60) return `${m} min`
  return `${Math.floor(m / 60)} h ${String(m % 60).padStart(2, '0')} min`
}

/** What the terminal says on stepping out: the goal the first time, the count on a return */
export function greeting(found: number, total: number): string[] {
  if (found >= total) return ['every light is home. the sky is yours.']
  if (found === 0) return [`${total} pieces of the northern lights fell tonight. find them and send them home.`, 'they hide. near one it gets warmer. look behind things, and under them.']
  return [`welcome back. ${found} of ${total} lights are home.`]
}

/** Said once a trip, when nothing has been found for a while */
export const LOST = 'lost? toll the church bell, west of the cabin, and the lights will answer.'
/** Seconds outdoors without a catch before that is said */
export const LOST_AFTER = 150

/** What the geyser's light says to somebody waiting by the pool, `until` seconds before the next burst; `far`: what it says while that is a while off, where it hides */
export function geyserSign(until: number, far = 'deep in the geyser’s pool. wait by it, and it will blow.'): string {
  if (until < 6) return 'here it comes. watch the pool.'
  if (until < 16) return 'the pool is rising. not long now.'
  if (until < 45) return 'the pool breathes deeper. wait by it.'
  return far
}

/** How a light that has to be hit was narrowly missed: a jump that landed too far from the ice's, or a snowball gone wide */
export type Miss = 'jump' | 'throw'

/** What a light says just after a narrow miss: `inTree`, the one up in the branches; otherwise the one under the ice */
export function missSign(by: Miss, inTree = false): string {
  if (inTree) return 'just wide. closer to the glow: aim right at it in the branches.'
  return by === 'jump' ? 'closer to the glow. land right over it.' : 'closer to the glow. throw right onto it.'
}

/** What the light under the lake's ice says as it is cracked free, by how many cracks it has had; `missed`: how it was just narrowly missed; `whole`: what it says before the first crack, where it hides */
export function iceSign(cracks: number, needed: number, missed: Miss | null = null, whole = 'a glow under the ice. jump on it, or throw snowballs at it.'): string {
  if (missed && cracks < needed) return missSign(missed)
  if (cracks <= 0) return whole
  if (cracks >= needed - 1) return 'the ice is all cracks. once more.'
  return 'the ice cracks. again.'
}

/** What the terminal says when a light goes home */
export function caughtLine(found: number, total: number): string {
  if (found >= total) return 'every light is home.'
  const left = total - found
  // The first one, whichever it was, says how the rest are found
  if (found === 1) return `1 of ${total} home. ${left} more hide out there: near one it gets warmer.`
  return `${found} of ${total} home. the sky grows brighter. ${left} to go.`
}

/** 1st, 2nd, 3rd, 4th … 11th, 12th, 13th … 21st */
export function ordinal(n: number): string {
  const teen = Math.floor(n / 10) % 10 === 1
  const end = teen ? 'th' : ({ 1: 'st', 2: 'nd', 3: 'rd' } as Record<number, string>)[n % 10] ?? 'th'
  return `${n}${end}`
}

/** Which hunt this was, as the closing card says it */
export const huntLine = (hunt: number) => (hunt <= 1 ? 'your first hunt' : `your ${ordinal(hunt)} hunt`)

/** The closing card: what was done, lightly kept score of, weighed against the best before it (`before`, null: the first hunt finished) */
export function endingLines(record: { seconds: number; throws: number; hunt?: number }, before: number | null = null): string[] {
  const throws = record.throws === 1 ? '1 snowball thrown' : `${record.throws} snowballs thrown`
  return ['every light is home', `${huntLine(record.hunt ?? 1)}: found in ${duration(record.seconds)} · ${throws}`, bestLine(record.seconds, before), 'the sky is yours. keep wandering, or start over and beat the time.']
}

/** One quiet line on the best time: kept the first time, then beaten or not */
export function bestLine(seconds: number, before: number | null): string {
  if (before === null) return 'your best time now. it is kept when you start over.'
  if (seconds >= before) return `your best is still ${duration(before)}.`
  return duration(seconds) === duration(before) ? 'a new best, by a hair.' : `a new best. the last was ${duration(before)}.`
}

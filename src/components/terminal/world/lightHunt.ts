import { sceneStore } from '../sceneStore'
import { caughtLine, geyserSign, iceSign, missSign, type Miss } from './huntRules'
import { finishHunt, huntRecord, resetHuntRecord } from './huntRecord'
import { HIDING, type HiddenLight } from './huntSpots'
import { say, showEnding } from './huntNews'
import { catchChime } from './huntSound'
import { CRACKS } from './wispRules'

export type { Challenge, HiddenLight } from './huntSpots'

/** How many spots each light has besides the first hunt's: a later hunt picks one of them */
export const LATER = 3

/** Three seeds that between them hide every light in each of its later spots: digit `i` of the first is `i` mod 3, of the next `i + 1`, of the last `i + 2` */
export const COVERING_SEEDS = [429240, 143080, 224840] as const

/**
 * Where the lights hide in a hunt: the first hunt (`seed` null) always in the first spot of each, so the opening
 * teaches the same way every time; a later hunt in one of each light's other spots, digit `i` of the seed written in
 * base 3 choosing for the `i`th light (so `COVERING_SEEDS` between them use every spot).
 */
export function layoutOf(seed: number | null): HiddenLight[] {
  return HIDING.map(({ id, challenge, spots }, i) => ({ id, challenge, ...spots[seed === null ? 0 : 1 + (Math.floor(seed / LATER ** i) % LATER)] }))
}

/** The first hunt's lights, in their order: every hunt has these ids, in this order */
export const HIDDEN_LIGHTS: HiddenLight[] = layoutOf(null)

let laid: { seed: number | null; lights: HiddenLight[] } = { seed: null, lights: HIDDEN_LIGHTS }

/** Where this hunt's lights hide, by the seed kept in the hunt record (the same array until the seed changes) */
export function currentLights(): HiddenLight[] {
  const { seed } = huntRecord()
  if (seed !== laid.seed) laid = { seed, lights: layoutOf(seed) }
  return laid.lights
}

/** How long the sky answers once they are all home, in seconds */
const STORM_SECONDS = 75

let calm: ReturnType<typeof setTimeout> | undefined

/** The whole sky at once; also what you get for walking back out after finding everything */
export function raiseStorm() {
  clearTimeout(calm)
  sceneStore.setState({ storm: true })
  calm = setTimeout(() => sceneStore.setState({ storm: false }), STORM_SECONDS * 1000)
}

/** When (seconds of `performance.now`) the church bell last called the lights, and the telescope last looked up */
export const huntCalls = { bell: -Infinity, telescope: -Infinity }
const now = () => performance.now() / 1000

/** The church bell tolls: every light still out there answers with a pillar of light */
export const tollForLights = () => void (huntCalls.bell = now())
/** Somebody looks through the telescope: the light up among the stars comes down */
export const lookThroughTelescope = () => void (huntCalls.telescope = now())

/**
 * What the lights that have to be won are doing, written by HiddenLights and the snowballs: seconds till the geyser
 * blows, cracks in the lake's ice, and the last narrow miss: when (seconds of `performance.now`), of which light, and how
 */
export const huntSigns = { geyserIn: Infinity, cracks: 0, missed: -Infinity, missedId: '', missedBy: 'jump' as Miss }
/** Seconds a light asks to be come closer to after a narrow miss */
const MISSED_FOR = 4

/** A jump or a snowball just missed this light, but not by much */
export function nearMiss(id: string, by: Miss) {
  huntSigns.missed = now()
  huntSigns.missedId = id
  huntSigns.missedBy = by
}

/** The hint of a light, as it stands this moment: the geyser's and the ice's say how far along they are, and one just missed asks for closer */
export function liveHint(light: HiddenLight): string {
  const missed = huntSigns.missedId === light.id && now() - huntSigns.missed < MISSED_FOR ? huntSigns.missedBy : null
  if (light.challenge === 'geyser') return geyserSign(huntSigns.geyserIn, light.hint)
  if (light.challenge === 'ice') return iceSign(huntSigns.cracks, CRACKS, missed, light.hint)
  if (missed && light.challenge === 'snowball') return missSign(missed, true)
  return light.hint
}

/** Sends a light home to the sky; the last one wakes it */
export function release(id: string) {
  const { lights, sound } = sceneStore.getState()
  if (lights.includes(id)) return
  const home = [...lights, id]
  sceneStore.setState({ lights: home })
  const total = HIDDEN_LIGHTS.length
  if (sound) catchChime(home.length, total)
  if (!HIDDEN_LIGHTS.every((l) => home.includes(l.id))) {
    // Long enough to be read while the light flies off, the first (which says how it goes) longer
    say([caughtLine(home.length, total)], home.length === 1 ? 9 : 7)
    return
  }
  finishHunt()
  raiseStorm()
  // The closing card says it all; nothing else is said over it
  say([], 0)
  showEnding(true)
}

/** The lights fall again, somewhere new (a new seed), and the score is wiped but for the best time */
export function startOver() {
  clearTimeout(calm)
  resetHuntRecord()
  showEnding(false)
  sceneStore.setState({ lights: [], storm: false })
  say(['the lights have fallen again, somewhere new. go and find them.'], 6)
}

/** The nearest one still out there, or null */
export function nearestLight(x: number, z: number, found: string[]): HiddenLight | null {
  const left = currentLights().filter((l) => !found.includes(l.id))
  return left.reduce<HiddenLight | null>((best, l) => (!best || Math.hypot(l.x - x, l.z - z) < Math.hypot(best.x - x, best.z - z) ? l : best), null)
}

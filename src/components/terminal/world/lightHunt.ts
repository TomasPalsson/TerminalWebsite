import { sceneStore } from '../sceneStore'
import { SITE as GEYSER } from './places/geyserLayout'
import { PX as PIER_X } from './places/pierLayout'
import { caughtLine, geyserSign, iceSign, missSign, type Miss } from './huntRules'
import { finishHunt, resetHuntRecord } from './huntRecord'
import { say, showEnding } from './huntNews'
import { catchChime } from './huntSound'
import { PLACES, type PlaceId } from './terrain'
import { CRACKS } from './wispRules'

/**
 * How a light is caught. Most are found and walked up to; a few have to be won: knocked out of a tree with a
 * snowball, taken for a ride on the sledge, thrown up by the geyser, called down by looking through the telescope,
 * cracked out of the lake's ice.
 */
export type Challenge = 'walk' | 'snowball' | 'sledge' | 'geyser' | 'stars' | 'ice'

export type HiddenLight = {
  id: string
  x: number
  z: number
  /** Metres above the ground */
  up: number
  hint: string
  challenge: Challenge
  /** Within this many metres it shows itself; beyond, only a glint now and then (see `glowAt`) */
  reveal: number
  /** How tall its folds stand while it waits, against a light in the open (1): one under something keeps low */
  squat?: number
}

const near = (place: PlaceId, dx: number, dz: number) => ({ x: PLACES[place].x + dx, z: PLACES[place].z + dz })
const lost = (id: string, at: { x: number; z: number }, up: number, reveal: number, hint: string, challenge: Challenge = 'walk'): HiddenLight => ({ id, ...at, up, reveal, hint, challenge })

/** Scattered pieces of the northern lights, one for every place worth the walk */
export const HIDDEN_LIGHTS: HiddenLight[] = [
  // The first is in sight from the door, to show how it goes: walk up to it, warmer, hot, home
  lost('cabin', { x: 6.1, z: 9.7 }, 1.2, 28, 'by the snowmen, outside the door. walk up to it'),
  lost('campfire', near('campfire', -5, -3), 1.5, 22, 'just out of the firelight'),
  lost('spring', near('spring', 5, -5), 1.3, 16, 'in the steam'),
  lost('telescope', near('telescope', -4, 3), 1.6, 80, 'up among the stars. look through the telescope', 'stars'),
  lost('sledhill', near('sledhill', 8.5, 4), 1.3, 22, 'by the sledge. it wants a ride down the hill', 'sledge'),
  // Frozen in under the ice, off the swans' side of the lake
  lost('lake', near('lake', 4, 6), 0.06, 14, 'a glow under the ice. jump on it, or throw snowballs at it.', 'ice'),
  lost('forest', near('forest', 5, 4), 4.8, 22, 'caught high in the branches. knock it loose with a snowball', 'snowball'),
  lost('elfrock', near('elfrock', 4.8, 1.5), 1.0, 14, 'behind the elves’ house'),
  // The farm's fell into the geyser on the flat east of it
  lost('farm', GEYSER, 0.6, 20, 'deep in the geyser’s pool. wait for it to blow', 'geyser'),
  // Deep in the ice cave, past its pool, hanging over the crystals under the vault: only seen from inside
  { ...lost('cave', { x: 79.0, z: PLACES.cave.z - 0.3 }, 2.6, 12, 'deep inside, past the pool, over the crystals'), squat: 0.5 },
  // At the waterline under the land end of the pier: look under the boards from the beach
  { ...lost('pier', { x: PIER_X + 0.8, z: -32.8 }, 0.3, 12, 'under the boards, at the water’s edge'), squat: 0.4 },
  lost('lighthouse', near('lighthouse', 6, 5), 1.5, 16, 'in the lighthouse’s shadow'),
]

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
  if (light.challenge === 'geyser') return geyserSign(huntSigns.geyserIn)
  if (light.challenge === 'ice') return iceSign(huntSigns.cracks, CRACKS, missed)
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

/** Every light back where it fell, and the score wiped but for the best time */
export function startOver() {
  clearTimeout(calm)
  resetHuntRecord()
  showEnding(false)
  sceneStore.setState({ lights: [], storm: false })
  say(['the lights have fallen again. go and find them.'], 5)
}

/** The nearest one still out there, or null */
export function nearestLight(x: number, z: number, found: string[]): HiddenLight | null {
  const left = HIDDEN_LIGHTS.filter((l) => !found.includes(l.id))
  return left.reduce<HiddenLight | null>((best, l) => (!best || Math.hypot(l.x - x, l.z - z) < Math.hypot(best.x - x, best.z - z) ? l : best), null)
}

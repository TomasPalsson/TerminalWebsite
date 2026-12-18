import { RECORDING_KEYS, wantRecording, type RecordingKey } from '../../../utils/recordings'
import { SITE as GEYSER_SITE } from './places/geyserLayout'
import { PLACES } from './terrain'

/**
 * Which recordings to fetch, by where the walker is. Wind, sea, gusts and footsteps play from the first moment and
 * are fetched on arrival (worldAudio.ts). Every other recording has one or more spots it is heard from, and is
 * asked for when the walker comes within `r` metres of one: as far as the sound carries, and some 25 m more to have
 * it there in time. Until it is, its place makes the sound itself, as it would with no recording at all.
 */
export const AT_ONCE = ['wind', 'sea', 'gust', 'step'] as const satisfies readonly RecordingKey[]

type Spot = { x: number; z: number; r: number }
type Later = Exclude<RecordingKey, (typeof AT_ONCE)[number]>

const { campfire, farm, spring, cave } = PLACES
/** The paddock (places/Horses.tsx): horses are heard, faintly, from a long way off */
const HORSES: Spot = { x: 15, z: 34, r: 60 }
/** Round the pool: its sounds are for somebody sitting in it */
const SPRING: Spot = { x: spring.x, z: spring.z, r: 30 }
/** Round the cave: it drips and creaks for those inside */
const CAVE: Spot = { x: cave.x, z: cave.z, r: 35 }

/** Round the geyser (places/Geyser.tsx): its pool simmers for somebody at the rope */
const GEYSER: Spot = { x: GEYSER_SITE.x, z: GEYSER_SITE.z, r: 42 }

/** Every recording that is not fetched at once must stand here, or it would only come after its first try at playing */
export const HEARD_FROM: Record<Later, readonly Spot[]> = {
  // The fire carries 14 m (places/campfireMath.ts)
  fire: [{ x: campfire.x, z: campfire.z, r: 40 }],
  snort: [HORSES],
  neigh: [HORSES],
  chew: [HORSES],
  baa: [{ x: farm.x, z: farm.z, r: 40 }],
  // The dog greets from 11 m, at the farm, and follows from there
  dogBark: [{ x: farm.x, z: farm.z, r: 45 }],
  // Ravens roost on the farm and carry 70 m (places/birdsSound.ts)
  ravenCroak: [{ x: farm.x, z: farm.z, r: 95 }],
  // Gulls ring over the fjord off the pier and carry 160 m
  gullCry: [{ x: 6, z: -72, r: 160 }],
  // The whale keeps to the fjord (places/whaleSchedule.ts) and is heard at up to 150 m
  whaleSong: [{ x: 8, z: -90, r: 150 }],
  // The skerry (places/sealsLayout.ts); seals carry 60 m
  sealRoar: [{ x: -8.5, z: -52.5, r: 85 }],
  // The owl hoots when touched, somewhere in the wood (places/woodLayout.ts)
  owlHoot: [{ x: 60, z: 51, r: 55 }],
  // The fox keeps near the walker wherever they go
  foxBark: [{ x: 0, z: 0, r: Infinity }],
  simmer: [SPRING, GEYSER],
  drip: [SPRING, CAVE],
  iceCrack: [CAVE],
}

const LATER = RECORDING_KEYS.filter((key): key is Later => key in HEARD_FROM)

/** Whether a recording could be heard, now or soon, by somebody standing at (x, z) */
export function withinEarshot(key: RecordingKey, x: number, z: number): boolean {
  const spots: readonly Spot[] | undefined = (HEARD_FROM as Partial<Record<RecordingKey, readonly Spot[]>>)[key]
  if (!spots) return (AT_ONCE as readonly RecordingKey[]).includes(key)
  for (const spot of spots) if (Math.hypot(x - spot.x, z - spot.z) <= spot.r) return true
  return false
}

/** Asks for whatever may soon be heard from where the walker stands. Cheap, and makes nothing: fit for once a second */
export function listenAhead(x: number, z: number, want: (key: RecordingKey) => void = wantRecording): void {
  for (const key of LATER) if (withinEarshot(key, x, z)) want(key)
}

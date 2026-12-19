import { sceneStore } from '../sceneStore'
import { playFx } from '../../../utils/roomFx'
import { PLACES, type PlaceId } from './terrain'

export type HiddenLight = { id: string; x: number; z: number; /** Metres above the ground */ up: number; hint: string }

const near = (place: PlaceId, dx: number, dz: number) => ({ x: PLACES[place].x + dx, z: PLACES[place].z + dz })

/** Scattered pieces of the northern lights, one for every place worth the walk */
export const HIDDEN_LIGHTS: HiddenLight[] = [
  { id: 'cabin', ...near('cabin', 6.5, -7), up: 1.2, hint: 'below the window' },
  { id: 'campfire', ...near('campfire', -5, -3), up: 1.5, hint: 'just out of the firelight' },
  { id: 'spring', ...near('spring', 5, -5), up: 1.3, hint: 'in the steam' },
  { id: 'telescope', ...near('telescope', -4, 3), up: 1.6, hint: 'where the stars are nearest' },
  { id: 'sledhill', ...near('sledhill', -4, -4), up: 1.4, hint: 'at the top of the run' },
  { id: 'lake', ...near('lake', 4, 6), up: 1.1, hint: 'over the ice' },
  { id: 'forest', ...near('forest', 5, 4), up: 2.0, hint: 'between the trees' },
  { id: 'elfrock', ...near('elfrock', 4.8, 1.5), up: 1.0, hint: 'behind the elves’ house' },
  { id: 'farm', ...near('farm', -9, 8), up: 1.3, hint: 'by the turf walls' },
  { id: 'cave', ...near('cave', -8.5, 4), up: 1.4, hint: 'at the foot of the columns' },
  { id: 'pier', ...near('pier', -4.5, 7), up: 1.2, hint: 'where the pier meets the shore' },
  { id: 'lighthouse', ...near('lighthouse', 6, 5), up: 1.5, hint: 'in the lighthouse’s shadow' },
  { id: 'launchpad', ...near('launchpad', -7, 6), up: 0.6, hint: 'where the rocket stands' },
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

/** Sends a light home to the sky; the last one wakes it */
export function release(id: string) {
  const { lights, sound } = sceneStore.getState()
  if (lights.includes(id)) return
  const found = [...lights, id]
  sceneStore.setState({ lights: found })
  if (sound) playFx('chime')
  if (HIDDEN_LIGHTS.every((l) => found.includes(l.id))) raiseStorm()
}

/** The nearest one still out there, or null */
export function nearestLight(x: number, z: number, found: string[]): HiddenLight | null {
  const left = HIDDEN_LIGHTS.filter((l) => !found.includes(l.id))
  return left.reduce<HiddenLight | null>((best, l) => (!best || Math.hypot(l.x - x, l.z - z) < Math.hypot(best.x - x, best.z - z) ? l : best), null)
}

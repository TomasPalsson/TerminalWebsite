import { edgeAt } from '../ice'
import { PLACES, levelOf } from '../terrain'

const LAKE = PLACES.lake
/** The lake's ice lies this far over its level bed (see Lake.tsx) */
const ICE = 0.03
/** The lobe of the ice the swans keep to, as a bearing from the lake's middle, and how far out along it they lie */
const BEARING = -1.1
const OUT = 13.2

/**
 * The roost: the north-east lobe of the lake, a couple of metres in from the shore that the walker from the cabin
 * comes down to. Far enough from the lake's middle that the map can name both.
 */
export const ROOST = { x: LAKE.x + Math.cos(BEARING) * OUT, z: LAKE.z + Math.sin(BEARING) * OUT }

/** Height of the ice they lie on */
export const iceLevel = () => levelOf('lake') + ICE

/** One swan: where it lies, which way it faces, how big it is, its colour, and from how far off (metres) somebody coming wakes it */
export type Bed = { x: number; z: number; yaw: number; size: number; tint: string; wakes: number }

/**
 * A pair and their grey young of last summer. The first sleeps lightest and is the one that calls; the first two
 * stay on a phone (see `thinned`): never one alone.
 */
export const BEDS: Bed[] = [
  { x: ROOST.x, z: ROOST.z, yaw: 0.5, size: 1.08, tint: '#ffffff', wakes: 26 },
  { x: ROOST.x + 1.05, z: ROOST.z + 0.55, yaw: -0.5, size: 1, tint: '#ffffff', wakes: 15 },
  { x: ROOST.x - 1.35, z: ROOST.z + 1.0, yaw: 1.3, size: 0.9, tint: '#b9b2a8', wakes: 12 },
]

/** How far the swans keep from the edge of the ice when they walk */
const MARGIN = 1.1

/** Whether a swan may stand here: on the ice, with room to the shore */
export function onTheirIce(x: number, z: number): boolean {
  const [dx, dz] = [x - LAKE.x, z - LAKE.z]
  return Math.hypot(dx, dz) < edgeAt(Math.atan2(dz, dx)) - MARGIN
}

/** The way to the middle of the lake from here, as a unit vector: where there is always more ice */
export function inward(x: number, z: number): [number, number] {
  const [dx, dz] = [LAKE.x - x, LAKE.z - z]
  const d = Math.hypot(dx, dz) || 1
  return [dx / d, dz / d]
}

import { groundAt, levelOf } from '../terrain'
import type { Perch } from './birdsFlight'
import { FX, FZ, HOUSE, PEN } from './farmLayout'
import { LANTERNS, LANTERN_HEIGHT, MOORINGS, TOP } from './pierLayout'

/** Somewhere a raven stands, and how far it may hop about there */
export type Roost = Perch & { room: number }

/** Towards the fold from the houses: the way a raven on a gable looks */
const WEST = -Math.PI / 2
/** How far the barge boards' point stands over the ridge's own height */
const GABLE_TOP = 0.2

/** Out in the snow round the fold, in farm coordinates: clear of the fence, the hay and the road's cairns */
const ON_THE_SNOW: [number, number][] = [[-13.5, -7], [-14.5, 5.5], [-6, -8.5], [-4.5, 9], [2.5, -9.5]]

/** Where the ravens of the farm sit: the three gable points over the doors, and the open snow outside the fold */
export function ravenRoosts(): Roost[] {
  const yard = levelOf('farm')
  const gables = HOUSE.zs.map((z): Roost => ({ x: FX + HOUSE.front - 0.02, y: yard + HOUSE.ridge + GABLE_TOP, z: FZ + z, face: WEST, room: 0 }))
  const snow = ON_THE_SNOW.map(([x, z]): Roost => {
    const middle = [(PEN.x0 + PEN.x1) / 2, (PEN.z0 + PEN.z1) / 2]
    return { x: FX + x, y: groundAt(FX + x, FZ + z), z: FZ + z, face: Math.atan2(middle[0] - x, middle[1] - z), room: 0.7 }
  })
  return [...gables, ...snow]
}

/**
 * Which roost a raven goes to: one it is not on, that its mate has not taken, and that the visitor is not standing
 * beside, if there is such a one. `roll` is a number from 0 up to 1 that picks among those left.
 */
export function chooseRoost(roosts: Perch[], from: number, taken: number, visitor: { x: number; z: number }, roll: number): number {
  const free = roosts.map((_, i) => i).filter((i) => i !== from && i !== taken)
  const calm = free.filter((i) => Math.hypot(roosts[i].x - visitor.x, roosts[i].z - visitor.z) > 8)
  const among = calm.length ? calm : free
  return among[Math.min(among.length - 1, Math.floor(roll * among.length))]
}

/** Tops on the pier a gull can stand on: two lantern posts out towards the end, and a bollard the boat is tied to */
export function gullStands(): Perch[] {
  // It comes in from over the water and stands looking along the boards
  const posts = [3, 6].map((i): Perch => ({ x: LANTERNS[i].x, y: TOP + LANTERN_HEIGHT + 0.45, z: LANTERNS[i].z, face: Math.atan2(-LANTERNS[i].side, 0.35) }))
  const bollard: Perch = { x: MOORINGS[0].x, y: TOP + 0.63, z: MOORINGS[0].z, face: Math.atan2(-1, -0.5) }
  return [...posts, bollard]
}

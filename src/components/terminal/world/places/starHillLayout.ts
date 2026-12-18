import type * as THREE from 'three'
import type { Part } from '../../room/geometry'
import type { Deck, Solid } from '../colliders'
import { PLACES, levelOf } from '../terrain'
import { DECK_H, deckParts, driftParts, rimParts, wallParts } from './starHillDeck'
import { blanketParts, benchParts, easelParts, hookLampParts, lanternParts, storyParts, stumpParts, suppliesParts, tripodParts } from './starHillGear'
import { placeAt, placeParts, type V3 } from './starHillGeo'
import { roseParts } from './starHillRose'
import { PIVOT_H } from './starHillScope'

export const CENTRE = PLACES.telescope
export const GROUND = levelOf('telescope')
export const TOP = GROUND + DECK_H

const BENCH: V3 = [CENTRE.x, TOP, CENTRE.z - 2.35]
const STUMP: V3 = [CENTRE.x - 1.55, TOP, CENTRE.z - 1.5]
const EASEL: V3 = [CENTRE.x + 1.8, TOP, CENTRE.z + 0.2]
const EASEL_YAW = -1.42
/** Board of the star chart: its middle and how it is tipped, for the card to lie on */
export const CHART = { at: placeAt(EASEL, EASEL_YAW, [0, 1.086, -0.013]), yaw: EASEL_YAW, lean: -0.32 }

/** Where the visitor's eyes go when sitting on the bench, at the right-hand end where the blanket is not */
export const SEAT: V3 = [BENCH[0] + 0.3, TOP + 1.2, BENCH[2] + 0.03]

/** Hit boxes, centre and size, for the things that can be touched */
export const HITS = {
  scope: { at: [CENTRE.x, TOP + PIVOT_H + 0.2, CENTRE.z] as V3, size: [0.9, 1.5, 0.9] as V3 },
  bench: { at: [BENCH[0], TOP + 0.6, BENCH[2]] as V3, size: [1.8, 1.1, 0.9] as V3 },
  flask: { at: placeAt(STUMP, 0, [-0.12, 0.67, -0.04]), size: [0.16, 0.36, 0.16] as V3 },
  mugs: { at: placeAt(STUMP, 0, [0.115, 0.56, 0.16]), size: [0.22, 0.12, 0.2] as V3 },
  chart: { at: CHART.at, size: [0.3, 0.75, 0.85] as V3 },
}

/** Where the two lanterns' flames burn, and where steam rises from the mugs */
export type Fires = { flames: V3[]; mugs: V3[] }

/** `wall` is the stones, which snow lies on; `parts` is everything else */
export type StaticBuild = { parts: Part[]; wall: Part[]; decks: Deck[]; solids: Solid[]; fires: Fires }

/** Everything that stands still, as parts in world coordinates; `shapes` are the scanned rocks the wall is built of */
export function buildStatic(shapes: THREE.BufferGeometry[]): StaticBuild {
  const deck = deckParts(CENTRE.x, GROUND, CENTRE.z)
  const wall = wallParts(shapes, CENTRE.x, GROUND, CENTRE.z)
  const top = wall.stones[Math.floor(wall.stones.length * 0.28)]
  const wallLamp: V3 = [top[0], top[1] + 0.17, top[2]]
  const stumpLamp = placeAt(STUMP, 0, [0.1, 0.504, -0.14])
  const hook = hookLampParts(CENTRE.x + 1.95, TOP, CENTRE.z - 1.25)
  const parts = [
    ...deck.parts,
    ...rimParts(CENTRE.x, GROUND, CENTRE.z),
    ...roseParts(CENTRE.x, GROUND, CENTRE.z),
    ...tripodParts(CENTRE.x, TOP, CENTRE.z),
    ...driftParts(CENTRE.x, GROUND, CENTRE.z),
    ...placeParts([...benchParts(), ...blanketParts(), ...storyParts()], BENCH, 0),
    ...placeParts([...stumpParts(), ...suppliesParts()], STUMP, 0),
    ...placeParts(easelParts(), EASEL, EASEL_YAW),
    ...lanternParts(...wallLamp),
    ...lanternParts(...stumpLamp, 0.8),
    ...hook.parts,
  ]
  const solids: Solid[] = [
    ...wall.solids,
    { x: CENTRE.x, z: CENTRE.z, r: 0.5 },
    { x: BENCH[0], z: BENCH[2] - 0.1, w: 1.8, d: 0.6 },
    { x: STUMP[0], z: STUMP[2], r: 0.4 },
    { x: EASEL[0], z: EASEL[2] - 0.2, r: 0.4 },
    { x: CENTRE.x + 1.95, z: CENTRE.z - 1.25, r: 0.1 },
  ]
  const mugs: V3[] = [placeAt(STUMP, 0, [0.16, 0.6, 0.12]), placeAt(STUMP, 0, [0.07, 0.6, 0.2])]
  return { parts, wall: wall.parts, decks: deck.decks, solids, fires: { flames: [[wallLamp[0], wallLamp[1] + 0.075, wallLamp[2]], [stumpLamp[0], stumpLamp[1] + 0.06, stumpLamp[2]], hook.flame], mugs } }
}

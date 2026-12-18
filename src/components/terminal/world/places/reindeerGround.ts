import { PLACES, SEA_LEVEL, WORLD_RADIUS, groundAt, slopeAt } from '../terrain'

/**
 * Where reindeer can be: open, dry ground they can stand on, away from everything people have built, from the wood,
 * and from the ground other animals keep. The herd asks this before it puts a hoof anywhere.
 */

export type Spot = { x: number; z: number }
/** What the herd needs to know of the land; the tests hand it a flat one */
export type Ground = { height: (x: number, z: number) => number; open: (x: number, z: number) => boolean }

/**
 * Where they are found: on the broad crown of the hill south of the wood, beyond the lake. It is the one piece of high
 * ground with room to leave in every direction; the hill over the ice cave is higher, and a trap.
 */
export const HOME: Spot = { x: 36, z: 88.5 }

/** The wood, as an ellipse a little wider than its trees */
const WOOD = { x: 60, z: 51, rx: 37, rz: 39 }
/** Ground that belongs to others: the horses' hollow, the ptarmigans' slope, the churchyard, the geyser inside its rope and the waterfall's rock and pool */
const KEPT: (Spot & { r: number })[] = [
  { x: 15, z: 34, r: 14 },
  { x: -19.5, z: 10.5, r: 12 },
  { x: -22.5, z: 0, r: 10 },
  { x: 75, z: 14, r: 10 },
  { x: -85, z: -34, r: 14 },
]
const PLACE_LIST = Object.values(PLACES)
/** How near a place they will pass, beyond its own radius */
const BERTH = 6
/** The walker is stopped 20 m inside the edge of the world; the herd turns a little before that, so it can be gone round */
const EDGE = WORLD_RADIUS - 23
/** Steeper than this is rock face, not hillside */
const STEEP = 0.75

/** Ground a reindeer may stand on */
export function openGround(x: number, z: number): boolean {
  if (Math.hypot(x, z) > EDGE) return false
  if (groundAt(x, z) < SEA_LEVEL + 1.5) return false
  if (Math.hypot((x - WOOD.x) / WOOD.rx, (z - WOOD.z) / WOOD.rz) < 1) return false
  if (PLACE_LIST.some((p) => Math.hypot(x - p.x, z - p.z) < p.r + BERTH)) return false
  if (KEPT.some((k) => Math.hypot(x - k.x, z - k.z) < k.r)) return false
  const [sx, sz] = slopeAt(x, z)
  return Math.hypot(sx, sz) < STEEP
}

/** The land as it is */
export const LAND: Ground = { height: groundAt, open: openGround }

import type { Deck, Solid } from '../colliders'
import { SEA_LEVEL } from '../terrain'

/** Centre line of the pier, and the height of its boards */
export const PX = 6
export const TOP = SEA_LEVEL + 1
/** First board, where the beach has sunk to the boards' height, and the far end */
export const Z0 = -29.6
export const Z1 = -62.2
export const WIDTH = 2.4
export const HALF = WIDTH / 2

/** Pairs of tarred posts, one row every three metres */
export const ROWS: number[] = Array.from({ length: 11 }, (_, i) => -31.5 - i * 3)
export const POST_X = HALF - 0.15

/** Lanterns on posts along the edges, sides alternating */
export const LANTERNS: { x: number; z: number; side: number }[] = Array.from({ length: 7 }, (_, i) => ({
  x: PX + (i % 2 ? 1 : -1) * (HALF - 0.1),
  z: -32.5 - i * 4.5,
  side: i % 2 ? 1 : -1,
}))
export const LANTERN_HEIGHT = 1.62

/** The bench looks north over the fjord; the rod stands beside it */
export const BENCH = { x: PX - 0.62, z: Z1 + 1.5 }
export const ROD = { x: PX + 0.78, z: Z1 + 1.05 }
export const ROD_TIP: [number, number, number] = [PX + 0.9, TOP + 1.7, Z1 - 1.5]
export const ROD_BUTT: [number, number, number] = [PX + 0.74, TOP + 0.15, Z1 + 2.3]
export const FISH_LANDS: [number, number, number] = [PX + 0.4, TOP + 0.05, Z1 + 1.7]

/** The ship's bell on its gallows, near the land end */
export const BELL = { x: PX - 0.5, z: -39.5, y: TOP + 2.2 }
export const GALLOWS_X = PX - (HALF - 0.12)

/** The rowing boat lies on the east side, bow to the north, held by two lines to posts */
export const BOAT = { x: PX + 2.7, z: -53.6 }
export const BOAT_FLOOR = SEA_LEVEL - 0.1
export const MOORINGS = [
  { x: PX + HALF - 0.05, z: BOAT.z - 1.7 },
  { x: PX + HALF - 0.05, z: BOAT.z + 1.7 },
]

export const DECKS: Deck[] = [
  { x: PX, z: (Z0 + Z1) / 2, w: WIDTH, d: Z0 - Z1, top: TOP },
  { x: BOAT.x, z: BOAT.z, w: 0.9, d: 2.8, top: BOAT_FLOOR },
  // Down the ladder and across to the boat, so nobody who sits in it is stranded
  { x: PX + HALF + 0.65, z: BOAT.z, w: 1.3, d: 0.7, top: BOAT_FLOOR },
]

export const SOLIDS: Solid[] = [
  ...LANTERNS.map(({ x, z }) => ({ x, z, r: 0.1 })),
  { x: GALLOWS_X, z: BELL.z, r: 0.12 },
  { x: PX - 0.85, z: -45.4, w: 0.8, d: 0.9 },
  { x: PX + 0.9, z: -47.2, r: 0.34 },
  { x: BENCH.x, z: BENCH.z, w: 1.5, d: 0.45 },
  { x: ROD.x, z: ROD.z, r: 0.12 },
  ...MOORINGS.map(({ x, z }) => ({ x, z, r: 0.12 })),
]

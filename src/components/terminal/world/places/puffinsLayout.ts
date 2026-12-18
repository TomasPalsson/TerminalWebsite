import { SEA_LEVEL, groundAt, noise2 } from '../terrain'

/**
 * Where the puffins live: a bluff of basalt columns on the east shore, its feet in the water, and a stack that the
 * sea has cut off from it. The columns stand on a honeycomb, each a step up or down from its neighbours, so the
 * landward side is a staircase of ledges a hand's reach from the beach. Everything is in the world's own metres.
 */

/** The middle of the bluff and of the stack, on the shore between the pier and the ice cave */
export const BLUFF = { x: 52, z: -35.2 } as const
export const STACK = { x: 59.5, z: -45.5 } as const
/** From the middle of a column to its corner; its flat sides face north and south */
export const COLUMN = 0.45
/** From the middle of a column to the middle of a side: half the way to the neighbour behind it */
export const INNER = (COLUMN * Math.sqrt(3)) / 2
/** The height of one step of the staircase */
export const STEP = 0.34

/** Which column of the honeycomb: `i` counts east, `j` south */
export type Cell = { i: number; j: number }

export const cellAt = ({ i, j }: Cell): { x: number; z: number } => ({ x: BLUFF.x + i * 1.5 * COLUMN, z: BLUFF.z + (j + (i & 1 ? 0.5 : 0)) * 2 * INNER })

const clamp01 = (v: number) => Math.min(1, Math.max(0, v))

/**
 * How high the rock stands over a spot before it is cut into columns, metres above the snow or the sea there; below
 * nothing where there is none. The bluff is a long back, highest to seaward and stepping down to the beach; the
 * stack is a tower.
 */
export function cragAt(x: number, z: number): number {
  const ragged = 1 + 0.22 * (noise2(x * 0.45 + 20, z * 0.45 + 7) - 0.5)
  const [dx, dz] = [x - BLUFF.x, z - BLUFF.z]
  const q = Math.hypot(dx / 5.4, dz / 3.9) * ragged
  // The top of the back lies north of the middle, so the south side is the long way down
  const lean = clamp01(0.5 - dz / 6)
  const bluff = (4.9 * lean + 0.9) * (1 - q ** 2.4)
  const s = Math.hypot(x - STACK.x, z - STACK.z) / 2.3
  const stack = 6.2 * (1 - (s * ragged) ** 5) + 0.5 * (noise2(x * 0.9, z * 0.9) - 0.5)
  return Math.max(bluff, stack)
}

/** The sea or the snow under a spot, whichever is higher: what a column stands on */
export const footAt = (x: number, z: number) => Math.max(groundAt(x, z), SEA_LEVEL)

const TOPS = new Map<number, number | null>()
const ODD = [0, 1, -1, 0, 2, 0, -1, 1, 0, 3, 0, -2, 1]

/** How high a column's flat top is above its foot, in whole steps and a little that is its own; null where no column stands */
export function topOf(cell: Cell): number | null {
  const key = (cell.i + 512) * 1024 + cell.j + 512
  const known = TOPS.get(key)
  if (known !== undefined) return known
  const { x, z } = cellAt(cell)
  const raw = cragAt(x, z)
  const own = (noise2(cell.i * 7.3 + 2, cell.j * 5.9) - 0.5) * 0.12
  // No column is quite as tall as the next: some have lost a length off the top, some stand a length or two proud
  const odd = ODD[Math.abs(cell.i * 5 + cell.j * 3 + ((cell.i * cell.j) % 4)) % ODD.length]
  const top = raw < 0.3 ? null : Math.max(1, Math.round(raw / STEP) + odd) * STEP + own
  TOPS.set(key, top)
  return top
}

/** Every column of bluff and stack */
export function columns(): (Cell & { x: number; z: number; foot: number; top: number })[] {
  const out: (Cell & { x: number; z: number; foot: number; top: number })[] = []
  for (let i = -10; i <= 17; i++) {
    for (let j = -19; j <= 7; j++) {
      const top = topOf({ i, j })
      if (top === null) continue
      const { x, z } = cellAt({ i, j })
      out.push({ i, j, x, z, foot: footAt(x, z), top })
    }
  }
  return out
}

const NEAR = { i: 0, j: 0 }
/** The column a spot is nearest to the middle of, and the six round it */
const ROUND: [number, number][] = [[0, 0], [0, -1], [0, 1], [-1, 0], [1, 0], [-1, 1], [1, 1], [-1, -1], [1, -1]]

/**
 * The height in the world of the tallest column at a spot or right beside it, or of the water or snow where there
 * is none: what a bird on the wing must clear.
 */
export function roofAt(x: number, z: number): number {
  const i = Math.round((x - BLUFF.x) / (1.5 * COLUMN))
  const j = Math.round((z - BLUFF.z) / (2 * INNER) - (i & 1 ? 0.5 : 0))
  let top = 0
  for (const [di, dj] of ROUND) {
    NEAR.i = i + di
    NEAR.j = j + dj
    const [cx, cz] = [BLUFF.x + NEAR.i * 1.5 * COLUMN, BLUFF.z + (NEAR.j + (NEAR.i & 1 ? 0.5 : 0)) * 2 * INNER]
    if (Math.hypot(cx - x, cz - z) < COLUMN + 0.2) top = Math.max(top, topOf(NEAR) ?? 0)
  }
  return footAt(x, z) + top
}

/**
 * A ledge with a burrow: a column top a puffin stands on, with the taller column behind it (to the north) to have
 * its burrow in. `y` is the ledge in the world; the burrow's mouth is in the face `INNER` behind the middle.
 */
export type Ledge = { x: number; y: number; z: number; pair: boolean; far: boolean }

/** A ledge is worth having when it is open to the south and has a wall behind it tall enough for a burrow */
function ledgeAt(cell: Cell): Ledge | null {
  const top = topOf(cell)
  const behind = topOf({ i: cell.i, j: cell.j - 1 })
  const before = topOf({ i: cell.i, j: cell.j + 1 })
  if (top === null || behind === null) return null
  const { x, z } = cellAt(cell)
  const here = footAt(x, z) + top
  const wall = footAt(x, z - 2 * INNER) + behind - here
  const drop = before === null ? top : here - (footAt(x, z + 2 * INNER) + before)
  if (wall < 0.3 || drop < 0.25) return null
  return { x, y: here, z, pair: false, far: false }
}

/** How high above the beach a ledge may be and still be touched from it, and how low it can be and stay dry */
const REACH = { low: 0.55, high: 1.75 }

/**
 * The ledges the colony uses, nearest the beach first: those on the bluff's landward steps that somebody on the
 * beach can reach, spaced out so that no two birds crowd each other, and two on the stack that nobody can.
 */
export function ledges(): Ledge[] {
  const near: Ledge[] = []
  const far: Ledge[] = []
  for (const c of columns()) {
    const ledge = ledgeAt(c)
    if (!ledge) continue
    const onStack = Math.hypot(c.x - STACK.x, c.z - STACK.z) < 4
    const up = ledge.y - c.foot
    if (onStack && up > 2.4) far.push({ ...ledge, far: true })
    else if (!onStack && up > REACH.low && up < REACH.high && groundAt(c.x, c.z + 1.6) > SEA_LEVEL + 0.05) near.push(ledge)
  }
  // From the middle of the face outwards on the bluff, from the top down on the stack; no two within a metre and a bit
  near.sort((a, b) => Math.abs(a.x - BLUFF.x) - Math.abs(b.x - BLUFF.x))
  far.sort((a, b) => b.y - a.y)
  const [kept, spare] = [spaced(near, 1.25, 5), spaced(far, 1.05, 2)]
  return [...kept.map((l, n) => ({ ...l, pair: n < 2 })), ...spare]
}

/** The first `most` of these that are more than `apart` from every one already taken */
function spaced(from: Ledge[], apart: number, most: number): Ledge[] {
  const kept: Ledge[] = []
  for (const l of from) if (kept.length < most && kept.every((k) => Math.hypot(k.x - l.x, k.z - l.z) > apart)) kept.push(l)
  return kept
}

/** Where somebody stands to look at them: on the beach before the middle of the face */
export const BEACH = { x: BLUFF.x, z: BLUFF.z + 5.5 } as const

/**
 * A burrow, measured from the middle of its ledge: the bank of turf it is dug into is cut off flat `face` behind
 * the middle, the mouth is so wide and so high, and a bird that has gone in stands `deep` behind the face.
 */
export const BURROW = { face: -0.17, wide: 0.1, high: 0.125, deep: 0.26 } as const
/** Where a bird stands on its ledge, in front of the middle: clear of the bank and of the edge */
export const STAND = 0.16
/** Two that share a ledge stand this far either side of its middle */
export const BESIDE = 0.13

/** Who stands where: which ledge, which side of it, and who its mate is (or -1) */
export type Place = { ledge: Ledge; side: number; mate: number }

/**
 * The colony, in the order it is thinned in: a device that shows only the first few (thrift's `thinned`) still
 * gets a pair that is whole, a bird by itself and one on the stack.
 */
export function roster(): Place[] {
  const all = ledges()
  const [near, far] = [all.filter((l) => !l.far), all.filter((l) => l.far)]
  const [first, second, ...single] = near
  const one = (ledge: Ledge): Place => ({ ledge, side: 0, mate: -1 })
  const two = (ledge: Ledge, from: number): Place[] => [{ ledge, side: -BESIDE, mate: from + 1 }, { ledge, side: BESIDE, mate: from }]
  return [...two(first, 0), one(single[0]), one(far[0]), one(single[1]), one(single[2]), ...two(second, 6), one(far[1])]
}

/** What nobody walks through: the back of the bluff, and the lower steps before it */
export const SOLIDS = [
  { x: BLUFF.x + 0.1, z: BLUFF.z - 0.63, w: 10.4, d: 5.95 },
  { x: BLUFF.x + 0.9, z: BLUFF.z + 2.8, w: 4.2, d: 1.1 },
] as const

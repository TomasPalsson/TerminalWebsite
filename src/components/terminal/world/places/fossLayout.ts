import type { Deck, Solid } from '../colliders'
import { groundAt, noise2, smoothstep } from '../terrain'

/**
 * Where the waterfall is and how big everything about it is, in the world's own metres. A shoulder of lava lies on
 * the north face of the west hill, under snow: `cragAt` is how high its top stands. The fall has eaten a horseshoe
 * out of its seaward side (`RIM` is the edge of that, `FACE` the foot of the columns under it): two spurs run down
 * to the beach either side, and between them the brook drops from the lip of the cap rock into a hollow (the one
 * the land's height function has there, terrain.ts) and runs from that over the shingle to the sea. Behind the
 * fall the columns stand back under the cap, and a ledge of broken column heads leads through.
 */

export type Spot = [number, number]

/** The middle of the lip, where the water leaves it: this is where the map puts the name */
export const LIP = { x: -85, z: -33.05 } as const
/** How high the water leaves the lip, how much higher the brook's banks stand, and how thick the cap rock is that lies on the columns */
export const TOP = 3.3
export const BANK = 0.3
export const CAP = 1.15
/** Where the water stands in the hollow, and the middle and reach of the sheet that is drawn for it */
export const POOL = { x: -85.1, y: -4.74, z: -35.35, r: 2.35 } as const
/** Half the width of the water at the lip, how fast it leaves it (m/s), and how fast the brook above runs */
export const WATER = { half: 1.3, out: 1.3, run: 1.5 } as const
export const G = 9.8

/** Corners of the horseshoe as [east of the lip, inland of it], from the toe of the west spur round to the toe of the east */
const RIM_AT: Spot[] = [
  [-7.1, -7.2], [-6.6, -5.4], [-6.0, -3.6], [-5.5, -1.6], [-5.3, 0.2], [-4.6, 1.3], [-3.0, 0.75], [-1.5, 0.12], [0, 0],
  [1.5, 0.12], [3.0, 0.75], [4.6, 1.3], [5.3, 0.2], [5.5, -1.6], [5.9, -3.2], [6.4, -4.9],
]
/** The foot of the columns under each of those corners: a step behind along the spurs, well back behind the fall */
const FACE_AT: Spot[] = [
  [-7.5, -7.3], [-7.0, -5.5], [-6.45, -3.6], [-5.95, -1.6], [-5.85, 0.5], [-5.4, 2.3], [-3.7, 3.1], [-1.8, 3.3], [0, 3.35],
  [1.8, 3.3], [3.7, 3.1], [5.4, 2.3], [5.85, 0.5], [5.95, -1.6], [6.35, -3.2], [6.8, -5.0],
]
const placed = (spots: Spot[]): Spot[] => spots.map(([u, v]) => [LIP.x + u, LIP.z + v])
const [RIM, FACE] = [placed(RIM_AT), placed(FACE_AT)]

/** A point on the smooth line through `points`, `k` of the way from the first to the last (Catmull and Rom's) */
export function along(points: Spot[], k: number): Spot {
  const at = Math.min(points.length - 1.0001, Math.max(0, k * (points.length - 1)))
  const i = Math.floor(at)
  const t = at - i
  const [a, b, c, d] = [points[Math.max(0, i - 1)], points[i], points[i + 1], points[Math.min(points.length - 1, i + 2)]]
  const blend = (n: 0 | 1) => 0.5 * (2 * b[n] + (c[n] - a[n]) * t + (2 * a[n] - 5 * b[n] + 4 * c[n] - d[n]) * t * t + (3 * b[n] - a[n] - 3 * c[n] + d[n]) * t * t * t)
  return [blend(0), blend(1)]
}

/** Both lines at the same `count` shares of the way round: spot `n` of the one stands over spot `n` of the other */
export const rimLine = (count: number): Spot[] => Array.from({ length: count }, (_, n) => along(RIM, n / (count - 1)))
export const faceLine = (count: number): Spot[] => Array.from({ length: count }, (_, n) => along(FACE, n / (count - 1)))

/** Which way is into the rock at spot `n` of a line that runs from the west toe round to the east */
export function inward(line: Spot[], n: number): Spot {
  const [a, b] = [line[Math.max(0, n - 1)], line[Math.min(line.length - 1, n + 1)]]
  const long = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1
  return [-(b[1] - a[1]) / long, (b[0] - a[0]) / long]
}

/** The brook from its spring on the hill to the lip: [x, z, half its width]. It wanders, as water on a shallow bed does */
export const BROOK: [number, number, number][] = [
  [-91.6, -10.5, 0.22], [-90.3, -13.4, 0.3], [-90.9, -16.2, 0.34], [-88.9, -18.6, 0.4], [-89.3, -21.2, 0.45], [-87.0, -23.2, 0.55],
  [-87.7, -25.7, 0.6], [-85.7, -27.5, 0.7], [-84.5, -29.6, 0.85], [-85.1, -31.6, 1.05], [LIP.x, LIP.z - 0.1, WATER.half],
]

/** How far a spot is from the brook's middle, metres */
export function fromBrook(x: number, z: number): number {
  let near = Infinity
  for (let n = 0; n + 1 < BROOK.length; n++) {
    const [[ax, az], [bx, bz]] = [BROOK[n], BROOK[n + 1]]
    const t = Math.min(1, Math.max(0, ((x - ax) * (bx - ax) + (z - az) * (bz - az)) / ((bx - ax) ** 2 + (bz - az) ** 2)))
    near = Math.min(near, Math.hypot(x - ax - (bx - ax) * t, z - az - (bz - az) * t))
  }
  return near
}

/**
 * How high the top of the lava stands at a spot: all but level behind the lip and rising a little towards the hill,
 * rounding off to both sides in steps, and running down to the beach in front as the two spurs do. The brook has
 * cut itself a bed in it. Where this is lower than the land there is no rock to be seen.
 */
export function cragAt(x: number, z: number): number {
  const [u, v] = [x - LIP.x, z - LIP.z]
  // The hill falls away to the east, so the lava ends sooner there
  const side = u < 0 ? 0.35 * Math.max(0, -u - 7) ** 1.6 : 0.42 * Math.max(0, u - 6.3) ** 1.5
  // Seaward the cap has broken away: a drop of three metres, and below it an apron of fallen stone under snow
  const sea = 3.2 * smoothstep(1.1, 3.3, -v) + 0.9 * Math.max(0, -v - 1.3)
  const flank = smoothstep(0.2, 1.4, side + sea)
  const rough = (0.5 * (noise2(x * 0.3 + 7, z * 0.3) - 0.5) + 0.2 * (noise2(x * 0.9, z * 0.9 + 4) - 0.5)) * smoothstep(1.5, 4.5, Math.abs(u)) * (1 + flank)
  const smooth = TOP + BANK + 0.08 * Math.max(0, v) - side - sea - 0.25 * Math.max(0, v - 7) ** 1.5 + rough
  // Flow on flow: down its sides the lava stands in steps, each a riser of bare rock and a tread that holds the snow
  const stepped = TREAD * (Math.floor(smooth / TREAD) + smoothstep(0.55, 0.9, smooth / TREAD - Math.floor(smooth / TREAD)))
  const top = smooth + (stepped - smooth) * 0.85 * flank
  // The brook's bed never rises on its way to the lip, so further in it has cut the deeper
  return top - Math.max(0, top - bedAt(z)) * smoothstep(2.3, 1.15, fromBrook(x, z))
}
/** How high the brook's bed lies where it crosses the lava */
export const bedAt = (z: number) => TOP + 0.03 * Math.max(0, z - LIP.z)
/** How high one flow of the lava lies on the last */
const TREAD = 1.5

/** The top of whatever is uppermost at a spot, lava or land */
export const topAt = (x: number, z: number) => Math.max(cragAt(x, z), groundAt(x, z))
/** How high the cliff stands over its own foot at a spot of the rim */
export const cliffAt = ([x, z]: Spot) => cragAt(x, z) - groundAt(x, z)
/** How much of its cap rock the lava still has at a spot: none down the spurs, where it has broken away */
export const capped = (z: number) => smoothstep(-2.6, -0.4, z - LIP.z)

/** Whether a spot lies inside this outline */
function within(outline: Spot[], x: number, z: number): boolean {
  let inside = false
  for (let i = 0, j = outline.length - 1; i < outline.length; j = i++) {
    const [[xi, zi], [xj, zj]] = [outline[i], outline[j]]
    if (zi > z !== zj > z && x < ((xj - xi) * (z - zi)) / (zj - zi) + xi) inside = !inside
  }
  return inside
}
/** A horseshoe closed by a line well out to sea */
const closed = (line: Spot[]): Spot[] => [...line, [line[line.length - 1][0] + 1.5, LIP.z - 14], [line[0][0] - 1.5, LIP.z - 14]]
const [OPEN, HOLLOW] = [closed(rimLine(80)), closed(faceLine(80))]
/** Whether a spot is under the open sky inside the horseshoe: out beyond the cap's edge */
export const inOpen = (x: number, z: number) => within(OPEN, x, z)
/** Whether a spot is in the horseshoe at all: in the open, or under the cap among the hanging columns */
export const inHollow = (x: number, z: number) => within(HOLLOW, x, z)
/** Whether a spot is in the rock itself: lava that stands over the land, and not the horseshoe the fall has cut */
export const inRock = (x: number, z: number, proud = 0.45) => cragAt(x, z) - groundAt(x, z) > proud && !inHollow(x, z)

/** Where the falling water is `t` seconds after it left the lip, `across` metres from the middle of it: [x, y, z] */
export function fallAt(t: number, across: number): [number, number, number] {
  // It spreads a little as it falls
  return [LIP.x + across * (1 + 0.16 * t), TOP - 0.5 * G * t * t, LIP.z - 0.1 - WATER.out * t]
}
/** Seconds the water is in the air */
export const FALL = Math.sqrt((2 * (TOP - POOL.y)) / G)

/**
 * The ledge behind the fall: heads of broken columns, level enough to walk on, from one spur to the other. `y` is
 * its top (just over the land at the foot of the back wall), `from` and `to` its seaward and its inner edge.
 */
const BACK = LIP.z + 3.3
export const LEDGE = { x: LIP.x, half: 5.1, from: LIP.z + 0.95, to: BACK - 0.2, y: Math.max(...[-4, -2, 0, 2, 4].map((u) => groundAt(LIP.x + u, BACK - 0.3))) + 0.12 } as const
/** What feet stand on there: the ledge, and a step up to it at either end */
export const DECKS: Deck[] = [
  { x: LEDGE.x, z: (LEDGE.from + LEDGE.to) / 2, w: LEDGE.half * 2 - 1.5, d: LEDGE.to - LEDGE.from, top: LEDGE.y },
  ...[-1, 1].map((side) => {
    const x = LEDGE.x + side * (LEDGE.half - 0.4)
    return { x, z: (LEDGE.from + LEDGE.to) / 2, w: 0.8, d: LEDGE.to - LEDGE.from, top: (LEDGE.y + groundAt(x + side * 0.5, LEDGE.from + 0.4)) / 2 }
  }),
]

/** The run from the hollow's sill over the shingle to the sea, in strands that part and meet again: [x, z, half its width] */
export const OUTFLOW: [number, number, number][][] = [
  [[-85.5, -37.3, 0.5], [-86.1, -38.4, 0.45], [-86.5, -39.6, 0.4], [-86.2, -40.9, 0.5], [-86.8, -42.9, 0.8]],
  [[-86.0, -38.2, 0.2], [-84.9, -38.5, 0.26], [-83.95, -39.5, 0.3], [-84.3, -40.8, 0.3], [-85.3, -41.6, 0.34], [-85.6, -43.0, 0.5]],
  [[-86.5, -39.6, 0.18], [-87.5, -40.5, 0.22], [-87.9, -41.7, 0.25], [-88.1, -43.0, 0.4]],
]
/** The bar of rock and ice across the seaward side of the hollow, which the outflow has cut through: [x, z] of its stones */
export const SILL: Spot[] = [[-88.4, -36.2], [-87.7, -37.1], [-86.7, -37.6], [-84.3, -37.65], [-83.4, -37.3], [-82.6, -36.6], [-82.3, -35.6]]

/** Where the sign with its name stands: on the beach east of the outflow, on the way from the lighthouse */
export const SIGN = { x: -78.4, z: -40.8 } as const

/** Whether a spot belongs to the waterfall: its rock, its hollow, its brook or its run to the sea. Animals that roam and grass that grows ask this, and keep off. */
export function atFoss(x: number, z: number, berth = 1): boolean {
  if (Math.abs(x - LIP.x) > 17 + berth || z > -8 || z < LIP.z - 11) return false
  if (z > LIP.z + 10.5) return fromBrook(x, z) < 1.6 + berth
  return cragAt(x, z) - groundAt(x, z) > -0.3 || Math.hypot(x - POOL.x, z - POOL.z) < 6.5 + berth || (Math.abs(x - POOL.x) < 4.5 + berth && z < POOL.z)
}

/** Circles along the edge of whatever `solid` says is solid, on a grid of `step` metres: what is inside them needs none */
function edgeOf(solid: (x: number, z: number) => boolean, step: number): Solid[] {
  const out: Solid[] = []
  for (let x = LIP.x - 17; x <= LIP.x + 17; x += step) {
    for (let z = LIP.z - 8; z <= LIP.z + 14; z += step) {
      if (!solid(x, z)) continue
      if ([[step, 0], [-step, 0], [0, step], [0, -step]].some(([dx, dz]) => !solid(x + dx, z + dz))) out.push({ x, z, r: step * 0.75 })
    }
  }
  return out
}

/** What nobody walks through: the rock all round its edge (under its snow one would be up to the neck), the deep of the pool, and the mound of rime beside it (fossTalus's `MOUND`) */
export const SOLIDS: Solid[] = [...edgeOf((x, z) => inRock(x, z, 0.5), 0.7), { x: POOL.x, z: POOL.z + 0.1, r: 1.55 }, { x: POOL.x + 2.4, z: POOL.z + 0.9, r: 0.75 }]

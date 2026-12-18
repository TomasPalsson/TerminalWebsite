import type { Solid } from '../colliders'
import { groundAt } from '../terrain'

/**
 * Where the waterfall is and how big everything about it is, in the world's own metres. A bench of lava stands out
 * of the north face of the west hill, level on top and ending in a cliff of basalt columns over the beach. A brook
 * comes down the hill, crosses the bench and falls from the lip of its cap rock into a hollow at the cliff's foot
 * (the one the land's height function has there, terrain.ts), and runs from that to the sea. Behind the fall the
 * columns stand back under the cap: there is room to walk through.
 */

type Spot = [number, number]

/** The middle of the lip, where the water leaves it: this is where the map puts the name */
export const LIP = { x: -85, z: -33.05 } as const
/** The top of the bench, and how thick the cap rock is that lies on the columns */
export const TOP = 3.3
export const CAP = 1.15
/** Where the water stands in the hollow, and the middle and reach of the sheet that is drawn for it */
export const POOL = { x: -85.1, y: -4.74, z: -35.35, r: 2.35 } as const
/** Half the width of the water at the lip, how fast it leaves it (m/s), and how fast the brook above runs */
export const WATER = { half: 1.05, out: 1.3, run: 1.5 } as const
export const G = 9.8

/** The foot of the cliff from its west end to its east, standing back in the middle behind the fall */
const FACE: Spot[] = [
  [-97.5, -22.8], [-95, -27.5], [-91.5, -30.8], [-88.8, -32.0], [-87.9, -30.8], [-85, -30.2], [-82.1, -30.8], [-81.2, -32.0], [-79.4, -30.6], [-77.6, -28.2], [-76.6, -25.2],
]
/** The edge of the cap rock over it: a little proud of the columns, and right out over the hollow in the middle */
const EDGE: Spot[] = [
  [-97.9, -22.9], [-95.3, -27.8], [-91.7, -31.15], [-88.9, -32.45], [-87, -32.95], [LIP.x, LIP.z], [-83, -32.95], [-81.1, -32.45], [-79.1, -30.9], [-77.25, -28.4], [-76.2, -25.2],
]
/** Where the bench runs back into the hill, to close its outline: ground that stands higher than the bench */
const BACK: Spot[] = [[-78.5, -17.5], [-99, -20.5]]
/** Which of the corners above are the recess: between them the cliff stands back under the cap */
const RECESS = { from: 3, to: 7 } as const

/** A point on the smooth line through `points`, `k` of the way from the first to the last (Catmull and Rom's) */
function along(points: Spot[], k: number): Spot {
  const at = Math.min(points.length - 1.0001, Math.max(0, k * (points.length - 1)))
  const i = Math.floor(at)
  const t = at - i
  const [a, b, c, d] = [points[Math.max(0, i - 1)], points[i], points[i + 1], points[Math.min(points.length - 1, i + 2)]]
  const blend = (n: 0 | 1) => 0.5 * (2 * b[n] + (c[n] - a[n]) * t + (2 * a[n] - 5 * b[n] + 4 * c[n] - d[n]) * t * t + (3 * b[n] - a[n] - 3 * c[n] + d[n]) * t * t * t)
  return [blend(0), blend(1)]
}

/** A line as so many spots, evenly spaced by `step` metres or as near as comes out whole */
function paced(points: Spot[], step: number, from = 0, to = 1): Spot[] {
  const fine = Array.from({ length: 400 }, (_, n) => along(points, from + ((to - from) * n) / 399))
  let long = 0
  const lengths = fine.map((p, n) => (n ? (long += Math.hypot(p[0] - fine[n - 1][0], p[1] - fine[n - 1][1])) : 0))
  const count = Math.max(2, Math.round(long / step) + 1)
  let n = 0
  return Array.from({ length: count }, (_, k) => {
    const want = (long * k) / (count - 1)
    while (n < fine.length - 2 && lengths[n + 1] < want) n++
    const t = (want - lengths[n]) / Math.max(1e-6, lengths[n + 1] - lengths[n])
    return [fine[n][0] + (fine[n + 1][0] - fine[n][0]) * t, fine[n][1] + (fine[n + 1][1] - fine[n][1]) * t]
  })
}

/** Which way is into the hill at spot `n` of a line that runs from the cliff's west end to its east */
export function inward(line: Spot[], n: number): Spot {
  const [a, b] = [line[Math.max(0, n - 1)], line[Math.min(line.length - 1, n + 1)]]
  const long = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1
  return [-(b[1] - a[1]) / long, (b[0] - a[0]) / long]
}

/** The foot of the cliff, a spot every `step` metres */
export const faceLine = (step: number): Spot[] => paced(FACE, step)
/** The edge of the cap, likewise */
export const edgeLine = (step: number): Spot[] => paced(EDGE, step)
/** The outline of the whole bench seen from above: its edge, and round the back through the hill */
export const benchOutline = (step: number): Spot[] => [...edgeLine(step), ...BACK]
/** The roof of the recess seen from above: out along the cap's edge and back along the columns */
export function roofOutline(step: number): Spot[] {
  const [a, b] = [RECESS.from / (FACE.length - 1), RECESS.to / (FACE.length - 1)]
  return [...paced(EDGE, step, a, b), ...paced(FACE, step, a, b).reverse()]
}

/** East of here the bench has broken down: its top steps down to the beach, and no cap rock lies on it */
export const BROKEN = -82
/** How high the top of the bench is at a spot: level, and falling away to the east where it has broken down */
export const benchAt = (x: number) => TOP - 0.85 * Math.max(0, x - BROKEN) ** 1.12
/** A spot far back in the hill that every part of the bench's edge can be seen from: its snow is laid out from here */
export const HEART: Spot = [-88, -19.5]

/** How high the cliff stands over its own foot at a spot of the face */
export const cliffAt = ([x, z]: Spot) => benchAt(x) - groundAt(x, z)

/** Whether a spot lies under the bench: inside its outline, on ground lower than its top */
export function underBench(x: number, z: number, outline = OUTLINE): boolean {
  if (groundAt(x, z) > benchAt(x) - 0.3) return false
  let inside = false
  for (let i = 0, j = outline.length - 1; i < outline.length; j = i++) {
    const [[xi, zi], [xj, zj]] = [outline[i], outline[j]]
    if (zi > z !== zj > z && x < ((xj - xi) * (z - zi)) / (zj - zi) + xi) inside = !inside
  }
  return inside
}
const OUTLINE = benchOutline(0.5)
/** Whether a spot is in the rock itself: under the bench and behind the foot of its cliff, so not in the recess, which is open */
const ROCK = [...paced(FACE, 0.5), ...BACK]
export const inRock = (x: number, z: number) => underBench(x, z, ROCK)

/** Where the falling water is `t` seconds after it left the lip, `across` metres from the middle of it: [x, y, z] */
export function fallAt(t: number, across: number): [number, number, number] {
  // It spreads a little as it falls
  return [LIP.x + across * (1 + 0.16 * t), TOP - 0.5 * G * t * t, LIP.z - 0.1 - WATER.out * t]
}
/** Seconds the water is in the air */
export const FALL = Math.sqrt((2 * (TOP - POOL.y)) / G)

/** The brook from its spring on the hill to the lip, and from the hollow's sill to the sea: [x, z, half its width] */
export const BROOK: [number, number, number][] = [[-90.5, -12.5, 0.25], [-89.4, -16, 0.4], [-87.6, -19.6, 0.5], [-86.3, -23.2, 0.6], [-85.5, -27, 0.8], [-85.05, -30.4, 0.95], [LIP.x, LIP.z - 0.12, WATER.half]]
export const OUTFLOW: [number, number, number][] = [[-85.5, -37.1, 0.5], [-86, -38.6, 0.6], [-86.5, -40.3, 0.75], [-86.7, -42.4, 1.1]]
/** The bar of rock and ice across the seaward side of the hollow, which the outflow has cut through: [x, z] of its stones */
export const SILL: Spot[] = [[-88.3, -36.1], [-87.6, -37.0], [-86.6, -37.5], [-84.5, -37.6], [-83.5, -37.3], [-82.7, -36.6], [-82.3, -35.6]]

/** What nobody walks through: the cliff all along its foot, the bench from behind, and the deep of the pool */
export const SOLIDS: Solid[] = [
  ...faceLine(1.3).flatMap((spot, n, line) => (cliffAt(spot) > 0.5 ? [{ x: spot[0] + inward(line, n)[0] * 0.75, z: spot[1] + inward(line, n)[1] * 0.75, r: 1.05 }] : [])),
  ...paced([[-99, -21.5], [-76.4, -18]], 0.8).flatMap(([x, z]) => {
    // Coming down the hill: stopped where the bench's snow is about to be over the walker's knees
    for (let down = 0; down < 12; down += 0.25) if (groundAt(x, z - down) < benchAt(x) - 0.45) return underBench(x, z - down - 0.5) ? [{ x, z: z - down - 0.9, r: 1.1 }] : []
    return []
  }),
  { x: POOL.x, z: POOL.z + 0.2, r: 1.5 },
]

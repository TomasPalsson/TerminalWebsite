import { seededRandom } from '../../random'
import { rod, tube } from '../../room/geometry'
import { BIRCH, ball, limb, put, type Piece, type Vec3 } from './elfRockGeo'

const TWIG = '#2c231e'

/** Three old birches round the clearing, each leaning in and reaching over the rock; rock space */
const TREES: { trunk: Vec3[]; reach: Vec3[] }[] = [
  {
    trunk: [[-3.8, 0, -0.8], [-3.9, 1.6, -0.85], [-3.6, 3.0, -0.7], [-3.0, 4.2, -0.55]],
    reach: [[-3.0, 4.2, -0.55], [-2.2, 4.75, -0.35], [-1.2, 4.9, 0.0], [-0.2, 4.7, 0.3]],
  },
  {
    trunk: [[3.9, 0, -1.2], [4.0, 1.5, -1.25], [3.6, 3.0, -1.1], [3.1, 4.0, -1.0]],
    reach: [[3.1, 4.0, -1.0], [2.4, 4.5, -0.7], [1.5, 4.7, -0.3], [0.6, 4.55, 0.2]],
  },
  {
    trunk: [[0.7, 0, -3.9], [0.55, 1.6, -3.7], [0.3, 3.1, -3.2], [0.1, 4.2, -2.5]],
    reach: [[0.1, 4.2, -2.5], [0.0, 4.65, -1.7], [-0.4, 4.5, -0.9], [-0.9, 4.2, -0.3]],
  },
]

type Random = () => number

/** A bough that forks twice: each fork is one thin tube, bent so it arcs out and droops at the end */
function bough(base: Vec3, dir: Vec3, length: number, radius: number, depth: number, random: Random): Piece[] {
  const end: Vec3 = [base[0] + dir[0] * length, base[1] + dir[1] * length - length * 0.12, base[2] + dir[2] * length]
  const mid: Vec3 = [base[0] + dir[0] * length * 0.5, base[1] + dir[1] * length * 0.5 + length * 0.1, base[2] + dir[2] * length * 0.5]
  const self = put(tube([base, mid, end], radius, 3, 4), TWIG)
  if (depth === 0) return [self]
  const fork = (k: number) => {
    const d: Vec3 = [dir[0] + (random() - 0.5) * 1.3, dir[1] + (random() - 0.4) * 0.5, dir[2] + (random() - 0.5) * 1.3]
    const m = Math.hypot(...d)
    return bough(mid, [d[0] / m, d[1] / m, d[2] / m], length * (0.6 + k * 0.1), radius * 0.6, depth - 1, random)
  }
  return [self, ...fork(0), ...fork(1)]
}

/** Adds a crooked midpoint between each pair, so nothing grows in a clean arc */
function wobble(points: Vec3[], amount: number, random: Random): Vec3[] {
  return points.flatMap((p, i): Vec3[] => {
    const q = points[i + 1]
    if (!q) return [p]
    return [p, [(p[0] + q[0]) / 2 + (random() - 0.5) * amount, (p[1] + q[1]) / 2 + (random() - 0.5) * amount * 0.6, (p[2] + q[2]) / 2 + (random() - 0.5) * amount]]
  })
}

/** Trunks, limbs and the boughs that fan off them */
export function trees(): Piece[] {
  const random = seededRandom(5)
  return TREES.map((t) => ({ trunk: wobble(t.trunk, 0.22, random), reach: wobble(t.reach, 0.5, random), root: t.trunk })).flatMap(({ trunk, reach, root }) => {
    const sprays = [0.15, 0.35, 0.55, 0.75, 0.95].flatMap((k) => {
      const span = reach.length - 1
      const [p, q] = [reach[Math.min(span - 1, Math.floor(k * span))], reach[Math.min(span, Math.floor(k * span) + 1)]]
      const f = (k * span) % 1
      const base: Vec3 = [p[0] + (q[0] - p[0]) * f, p[1] + (q[1] - p[1]) * f, p[2] + (q[2] - p[2]) * f]
      const away = random() * Math.PI * 2
      return bough(base, [Math.cos(away) * 0.8, 0.35, Math.sin(away) * 0.8], 0.55 + random() * 0.4, 0.014, 2, random)
    })
    const low = bough(trunk[4], [-Math.sign(root[0][0]) * 0.8, 0.5, 0.3], 0.8, 0.03, 2, random)
    return [...limb(trunk, 0.2, BIRCH, 0.55), ...limb(reach, 0.055, BIRCH, 0.6), ...sprays, ...low, put(ball(0.26, 8, 6), '#15130f', [trunk[0][0], 0.02, trunk[0][2]], [0, 0, 0], [1, 0.4, 1])]
  })
}

export const TRUNKS: [number, number][] = TREES.map(({ trunk }) => [trunk[0][0], trunk[0][2]])

/** Strings of tiny lights: a garland between the two near trees and five strands hanging from twigs */
export function lightStrings(): { wire: Piece[]; bulbs: Vec3[] } {
  const garland: Vec3[] = [[-2.9, 4.1, -0.55], [-2.0, 3.65, 0.1], [-0.9, 3.5, 0.55], [0.4, 3.55, 0.6], [1.6, 3.75, 0.2], [2.8, 3.95, -0.8]]
  const strands: Vec3[][] = [
    [[-1.2, 4.88, 0.0], [-1.25, 4.4, 0.04], [-1.15, 3.95, 0.0], [-1.2, 3.6, 0.03]],
    [[-0.35, 4.72, 0.28], [-0.3, 4.3, 0.3], [-0.4, 3.9, 0.27], [-0.34, 3.7, 0.3]],
    [[1.5, 4.68, -0.3], [1.45, 4.2, -0.28], [1.55, 3.8, -0.3], [1.5, 3.55, -0.27]],
    [[2.4, 4.5, -0.7], [2.45, 4.1, -0.65], [2.38, 3.8, -0.7], [2.42, 3.6, -0.68]],
    [[-2.2, 4.72, -0.35], [-2.15, 4.3, -0.3], [-2.25, 3.9, -0.35], [-2.2, 3.7, -0.32]],
  ]
  const curves = [garland, ...strands]
  const wire = curves.map((points) => put(tube(points, 0.0016, 4, points.length * 3), '#14110f'))
  const bulbs = curves.flatMap((points, ci) => {
    const count = ci === 0 ? 14 : 7
    return Array.from({ length: count }, (_, i) => curveAt(points, (i + 0.5) / count))
  })
  return { wire, bulbs }
}

/** A point along a Catmull-Rom path through the points, k from 0 to 1 */
function curveAt(points: Vec3[], k: number): Vec3 {
  const t = k * (points.length - 1)
  const i = Math.min(points.length - 2, Math.floor(t))
  const f = t - i
  const [a, b, c, d] = [points[Math.max(0, i - 1)], points[i], points[i + 1], points[Math.min(points.length - 1, i + 2)]]
  return [0, 1, 2].map((n) => 0.5 * (2 * b[n] + (c[n] - a[n]) * f + (2 * a[n] - 5 * b[n] + 4 * c[n] - d[n]) * f * f + (3 * b[n] - a[n] - 3 * c[n] + d[n]) * f * f * f)) as Vec3
}

/** A bulb's little brass cap, for the village mesh */
export const bulbCaps = (bulbs: Vec3[]): Piece[] => bulbs.map((b) => put(rod(0.004, 0.008, 5), '#14110f', [b[0], b[1] + 0.012, b[2]]))

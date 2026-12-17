import { seededRandom } from '../../random'
import type { Deck, Solid } from '../colliders'
import { PLACES, levelOf } from '../terrain'

/** Everything about where things lie round the hot spring. Local metres: x east, z south, the pool's middle at 0 */
export const CENTER = PLACES.spring
export const GROUND = levelOf('spring')
/** The water lies this far above the ground; the stones hold it in */
export const WATER = 0.1
/** Direction (from the middle) of the steps: south-west, where the path from the cabin comes in */
export const STEPS = 2.55
/** Where the screen stands, north-east, so the view north over the fjord stays clear */
export const SCREEN = -0.55

/** Pool outline, irregular like water that found its own way: about 4.5 m across */
export const poolRadius = (a: number) => 2.25 * (1 + 0.1 * Math.sin(2 * a + 0.8) + 0.07 * Math.sin(3 * a + 2.1) + 0.04 * Math.sin(5 * a + 1))

/** Eyes of somebody sitting in the middle of the south side, 0.45 above the water */
export const SEAT: [number, number, number] = [CENTER.x, GROUND + WATER + 0.45, CENTER.z + 1.2]

/** Shortest turn between two directions */
export const apart = (a: number, b: number) => Math.abs(Math.atan2(Math.sin(a - b), Math.cos(a - b)))

/** Yaw that turns a thing's local +z to look at the middle from direction `a` */
export const facing = (a: number) => Math.atan2(-Math.cos(a), -Math.sin(a))

/** Where a point at direction `a` and distance `r` from the middle is, locally */
export const polar = (a: number, r: number): [number, number] => [Math.cos(a) * r, Math.sin(a) * r]

export type Stone = { x: number; z: number; y: number; sx: number; sy: number; sz: number; turn: number; seed: number; big: boolean; tint: string; a: number }

const WET = ['#1d2126', '#252a30', '#2b3036', '#191c21', '#222a2d', '#2a2d33']

/** The ring of dark wet stones, with a gap for the steps; the larger ones are solid */
export function ringStones(): Stone[] {
  const random = seededRandom(31)
  const list: Stone[] = []
  const count = 30
  for (let i = 0; i < count; i++) {
    const a = ((i + (random() - 0.5) * 0.5) / count) * Math.PI * 2 - Math.PI
    if (apart(a, STEPS) < 0.42) continue
    const big = i % 4 === 0
    const sx = big ? 0.36 + random() * 0.1 : 0.2 + random() * 0.1
    const [sy, sz] = [sx * (0.55 + random() * 0.25), sx * (0.7 + random() * 0.25)]
    const [x, z] = polar(a, poolRadius(a) + sx * 0.55 + random() * 0.12)
    list.push({ x, z, y: sy * 0.5 - 0.03, sx, sy, sz, turn: random() * 6.28, seed: i * 3.7, big, tint: WET[i % WET.length], a })
  }
  return list
}

/** Smaller stones strewn outside the ring; snow settles on their tops */
export function outerStones(): Stone[] {
  const random = seededRandom(77)
  const list: Stone[] = []
  for (let i = 0; i < 17; i++) {
    const a = (i / 17) * Math.PI * 2 - Math.PI + random() * 0.3
    if (apart(a, STEPS) < 0.55) continue
    const s = 0.13 + random() * 0.14
    const [x, z] = polar(a, poolRadius(a) + 0.75 + random() * 0.55)
    list.push({ x, z, y: s * 0.3, sx: s, sy: s * 0.6, sz: s * 0.85, turn: random() * 6.28, seed: 50 + i * 2.3, big: false, tint: WET[(i + 2) % WET.length], a })
  }
  return list
}

export type Lip = { x: number; z: number; sx: number; sy: number; sz: number; turn: number; seed: number }

/** Snow that has melted back from the water in soft rounded lips */
export function snowLips(): Lip[] {
  const random = seededRandom(5)
  const list: Lip[] = []
  const count = 46
  for (let i = 0; i < count; i++) {
    const a = (i / count) * Math.PI * 2 - Math.PI + (random() - 0.5) * 0.12
    if (apart(a, STEPS) < 0.5) continue
    const sx = 0.4 + random() * 0.38
    const [x, z] = polar(a, poolRadius(a) + 1.2 + random() * 0.45)
    list.push({ x, z, sx, sy: 0.06 + random() * 0.06, sz: sx * (0.5 + random() * 0.3), turn: a + Math.PI / 2 + (random() - 0.5) * 0.6, seed: 90 + i })
  }
  return list
}

/** World-space circles for the larger stones only */
export const stoneSolids = (stones: Stone[]): Solid[] =>
  stones.filter((s) => s.big).map((s) => ({ x: CENTER.x + s.x, z: CENTER.z + s.z, r: s.sx * 0.8 }))

/** Step slabs from the outside in: [distance past the edge, height, width, depth] */
export const SLABS: [number, number, number, number][] = [[1.0, 0.22, 1.1, 0.6], [0.42, 0.14, 1.2, 0.55], [-0.08, 0.05, 1.2, 0.5]]

export const slabAt = (k: number): { x: number; z: number; turn: number } => {
  const [x, z] = polar(STEPS, poolRadius(STEPS) + SLABS[k][0])
  return { x, z, turn: facing(STEPS) }
}

/** The two slabs above the water can be stood on */
export const stepDecks = (): Deck[] =>
  [0, 1].map((k) => {
    const { x, z, turn } = slabAt(k)
    return { x: CENTER.x + x, z: CENTER.z + z, w: SLABS[k][2], d: SLABS[k][3], turn, top: GROUND + SLABS[k][1] }
  })

/** Candles stand on these ring stones: by the steps, and on the far side */
export const candleStones = (stones: Stone[]): Stone[] =>
  [...stones].sort((p, q) => apart(p.a, STEPS) - apart(q.a, STEPS)).slice(0, 4).concat(stones.filter((s) => apart(s.a, -0.25) < 0.3).slice(0, 2))

/** The screen and the bench can be walked into; the bucket and slippers are not in the way */
export const furnitureSolids = (): Solid[] => {
  const [sx, sz] = polar(SCREEN, 3.85)
  const [bx, bz] = polar(0.5, 3.7)
  return [
    { x: CENTER.x + sx, z: CENTER.z + sz, w: 1.7, d: 0.5, turn: facing(SCREEN) },
    { x: CENTER.x + bx, z: CENTER.z + bz, w: 1.15, d: 0.34, turn: facing(0.5) },
  ]
}

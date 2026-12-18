import type { Sdf } from '../../room/cat/surfaceNets'
import { rod, tube } from '../../room/geometry'
import { frontAt, hitRock, topAt } from './elfRockField'
import { seededRandom } from '../../random'
import { box, ICE, frame, moving, pebble, put, ring, type Piece, type Vec3 } from './elfRockGeo'
import type { Tread } from './elfRockStones'

const WOOD = '#7a553a'
const DARK_WOOD = '#4f3622'

/** A point on the wall at (x, y), and which way the wall faces there */
function wall(field: Sdf, x: number, y: number): { at: Vec3; yaw: number } {
  const { at, normal } = frontAt(field, x, y)
  return { at, yaw: Math.atan2(normal[0], normal[2]) }
}

/** Where each tread of a stair sits on the wall, the lowest first */
export function treadsOf(field: Sdf, from: [number, number], to: [number, number], steps: number): Tread[] {
  const rise = (to[1] - from[1]) / steps
  return Array.from({ length: steps }, (_, i) => {
    const k = (i + 1) / steps
    return { ...wall(field, from[0] + (to[0] - from[0]) * k, from[1] + (to[1] - from[1]) * k), rise }
  })
}

/** The rail of the tiny stone stairs, on their open side: a post at each tread, a rope through their tops. The treads are scanned stone (elfRockStones.ts). */
export function stairRail(treads: Tread[]): Piece[] {
  const tops = treads.map(({ at, yaw }): Vec3 => [at[0] + 0.13 * Math.cos(yaw) + 0.09 * Math.sin(yaw), at[1] + 0.1, at[2] - 0.13 * Math.sin(yaw) + 0.09 * Math.cos(yaw)])
  const posts = treads.flatMap(({ at, yaw }) => frame([put(rod(0.0035, 0.09, 5), DARK_WOOD, [0.13, 0.045, 0.09])], at, yaw))
  return [...posts, put(tube(tops, 0.0025, 4, treads.length * 2), '#8a7350')]
}

/** A balcony of planks on two brackets, a rail of posts with a handrail, and a hook for the washing */
export function balcony(field: Sdf, x: number, y: number, width: number): Piece[] {
  const { at, yaw } = wall(field, x, y)
  const posts = Array.from({ length: 7 }, (_, i) => -width / 2 + (i / 6) * width)
  const local: Piece[] = [
    put(box(width, 0.016, 0.2, 0.004), '#5a4130', [0, -0.008, 0.1]),
    ...[-0.3, -0.1, 0.1, 0.3].map((k) => put(box(0.003, 0.002, 0.2), '#241912', [width * k, 0.001, 0.1])),
    ...[-1, 1].map((s) => put(box(0.012, 0.012, 0.18), DARK_WOOD, [s * width * 0.36, -0.05, 0.08], [0.6, 0, 0])),
    ...posts.map((px) => put(rod(0.0035, 0.07, 6), DARK_WOOD, [px, 0.035, 0.19])),
    ...[-1, 1].map((s) => put(rod(0.0035, 0.07, 6), DARK_WOOD, [s * width / 2, 0.035, 0.01])),
    put(box(width + 0.012, 0.01, 0.014, 0.004), WOOD, [0, 0.074, 0.19]),
    ...[-1, 1].map((s) => put(box(0.012, 0.01, 0.19, 0.004), WOOD, [s * width / 2, 0.074, 0.1])),
  ]
  return frame(local, at, yaw)
}

/** A washing line between two points, and what hangs from it: a shirt, a sock, a rag, all moving */
export function washing(a: Vec3, b: Vec3): Piece[] {
  const mid: Vec3 = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2 - 0.035, (a[2] + b[2]) / 2 + 0.012]
  const line = put(tube([a, [(a[0] * 3 + b[0]) / 4, (a[1] * 3 + b[1]) / 4 - 0.028, (a[2] * 3 + b[2]) / 4], mid, [(a[0] + b[0] * 3) / 4, (a[1] + b[1] * 3) / 4 - 0.028, (a[2] + b[2] * 3) / 4], b], 0.0008, 4, 16), '#cfc7b8')
  const axis: Vec3 = [b[0] - a[0], 0, b[2] - a[2]]
  const len = Math.hypot(...axis)
  const unit = axis.map((v) => v / len) as Vec3
  const turn = Math.atan2(unit[0], unit[2]) - Math.PI / 2
  const cloth = (k: number, w: number, h: number, color: string): Piece[] => {
    const top: Vec3 = [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k - 0.035 * 4 * k * (1 - k) - 0.002, a[2] + (b[2] - a[2]) * k + 0.01]
    return moving([put(box(w, h, 0.0025, 0.001), color, [top[0], top[1] - h / 2, top[2]], [0, turn, 0])], 3, top, unit)
  }
  return [line, ...cloth(0.25, 0.075, 0.1, '#d9694b'), ...cloth(0.5, 0.035, 0.065, '#ece5d4'), ...cloth(0.72, 0.065, 0.085, '#5a9acb'), ...cloth(0.9, 0.03, 0.07, '#e3bb4a')]
}

/** A stone chimney with a cap and a clay pot; returns the pieces and where the smoke starts */
export function chimney(field: Sdf, x: number, z: number, height: number): { pieces: Piece[]; top: Vec3 } {
  const { at } = topAt(field, x, z)
  const y = at[1] - 0.04
  const pieces = [
    put(box(0.085, height, 0.085, 0.01), '#3b3a3f', [x, y + height / 2, z], [0, 0.4, 0]),
    put(box(0.105, 0.025, 0.105, 0.008), '#4a4a50', [x, y + height, z], [0, 0.4, 0]),
    put(rod(0.022, 0.05, 10, 0.017), '#7a4a35', [x, y + height + 0.035, z]),
  ]
  return { pieces, top: [x, y + height + 0.065, z] }
}

/** A rope bridge between two points: planks on two ropes, a post at each end */
export function ropeBridge(a: Vec3, b: Vec3): Piece[] {
  const dir: Vec3 = [b[0] - a[0], b[1] - a[1], b[2] - a[2]]
  const len = Math.hypot(...dir)
  const yaw = Math.atan2(dir[0], dir[2])
  const at = (k: number, side: number, lift: number): Vec3 => {
    const sag = -0.07 * 4 * k * (1 - k)
    return [a[0] + dir[0] * k + Math.cos(yaw) * side, a[1] + dir[1] * k + sag + lift, a[2] + dir[2] * k - Math.sin(yaw) * side]
  }
  const rope = (side: number, lift: number, r: number) => put(tube(Array.from({ length: 8 }, (_, i) => at(i / 7, side, lift)), r, 4, 12), '#8a7350')
  const planks = Array.from({ length: Math.floor(len / 0.035) }, (_, i) => {
    const k = (i + 0.5) / Math.floor(len / 0.035)
    return put(box(0.085, 0.006, 0.026, 0.002), i % 2 ? '#5a4130' : '#4a3426', at(k, 0, 0), [0, yaw, (i % 3) * 0.04 - 0.04])
  })
  const hands = [-1, 1].flatMap((s) => [rope(s * 0.045, 0.06, 0.0018), ...Array.from({ length: 5 }, (_, i) => put(rod(0.0012, 0.06, 4), '#8a7350', at((i + 0.5) / 5, s * 0.045, 0.03)))])
  const posts = [a, b].map((p, i) => put(rod(0.007, 0.1, 6), DARK_WOOD, [p[0], p[1] + 0.04, p[2]], [0, 0, 0.0 + i * 0]))
  return [rope(-0.04, 0, 0.0022), rope(0.04, 0, 0.0022), ...planks, ...hands, ...posts]
}

/** The mill: a spoked wheel with paddles turning on a bracket, a wooden trough above it, ice below */
export function mill(field: Sdf, x: number, y: number): { pieces: Piece[]; path: Vec3[] } {
  const { at, yaw } = wall(field, x, y)
  const R = 0.27
  const wheel: Piece[] = [
    put(ring(R, 0.011, 28), WOOD),
    put(ring(R * 0.62, 0.006, 20), DARK_WOOD),
    put(rod(0.025, 0.045, 12), DARK_WOOD, [0, 0, 0], [Math.PI / 2, 0, 0]),
    ...Array.from({ length: 8 }, (_, i) => put(box(0.008, R * 1.9, 0.01, 0.002), DARK_WOOD, [0, 0, 0], [0, 0, (i / 8) * Math.PI])),
    ...Array.from({ length: 14 }, (_, i) => {
      const a = (i / 14) * Math.PI * 2
      return put(box(0.075, 0.016, 0.07, 0.003), WOOD, [Math.cos(a) * R, Math.sin(a) * R, 0], [0, 0, a + 0.5])
    }),
  ]
  const fixed: Piece[] = [
    put(rod(0.008, 0.2, 8), DARK_WOOD, [0, 0, -0.1], [Math.PI / 2, 0, 0]),
    put(box(0.09, 0.012, 0.16, 0.004), DARK_WOOD, [-0.02, R + 0.1, -0.05], [0, 0, 0.12]),
    put(box(0.03, 0.02, 0.1, 0.004), '#3a3a40', [0, 0, -0.13]),
    put(pebble(0.2, 0.018, 0.16, 5), ICE, [0, -y + 0.02, 0.1]),
  ]
  const standoff = 0.13
  const local = frame([...moving(wheel, 1, [0, 0, 0], [0, 0, 1]), ...fixed], [0, 0, standoff], 0)
  const [c, s] = [Math.cos(yaw), Math.sin(yaw)]
  const toRock = ([px, py, pz]: Vec3): Vec3 => [at[0] + px * c + pz * s, at[1] + py, at[2] - px * s + pz * c]
  const flow: Vec3[] = [[0, R + 0.38, 0.04], [0, R + 0.16, 0.1], [0, R + 0.03, standoff], [0.06, -R + 0.02, standoff + 0.04], [0.07, -y + 0.03, standoff + 0.12]]
  return { pieces: frame(local, at, yaw), path: flow.map(toRock) }
}

/** The lip of the roof over a shelf at x: the furthest out that there is still rock overhead, found by walking in from the front */
function lipOver(field: Sdf, x: number, floor: number): Vec3 | null {
  const back = frontAt(field, x, floor + 0.55).at[2]
  for (let z = back + 0.84; z > back + 0.03; z -= 0.06) {
    if (field(x, floor + 0.3, z) < 0.02) continue
    const roof = hitRock(field, [x, floor + 0.3, z], [0, 1, 0]).at
    if (roof[1] < floor + 1.2) return roof
  }
  return null
}

/** Icicles hanging from the lip of the roof over a shelf, where the day's melt runs off and freezes again */
export function icicles(field: Sdf, x0: number, x1: number, floor: number, count: number, seed: number): Piece[] {
  const random = seededRandom(seed)
  return Array.from({ length: count }, (_, i) => {
    const x = x0 + ((i + random() * 0.8) / count) * (x1 - x0)
    const lip = lipOver(field, x, floor)
    // Most are short; a few have had all winter
    const len = 0.035 + random() * 0.07 + random() ** 4 * 0.2
    const turn: Vec3 = [(random() - 0.5) * 0.1, 0, (random() - 0.5) * 0.1]
    return lip ? [put(rod(0.0012, len, 5, 0.007 + len * 0.05 + random() * 0.004), ICE, [x, lip[1] - len / 2 + 0.01, lip[2] - random() * 0.03], turn)] : []
  }).flat()
}

/** A timbered wall built across a niche: limewash between dark beams, with braces; doors and windows are set in it */
export function facade(field: Sdf, [x0, x1]: [number, number], [y0, y1]: [number, number], color: string): Piece[] {
  const [xc, yc] = [(x0 + x1) / 2, (y0 + y1) / 2]
  const z = frontAt(field, xc, yc).at[2]
  const [w, h] = [x1 - x0, y1 - y0]
  const beam = (bw: number, bh: number, x: number, y: number, turn = 0) => put(box(bw, bh, 0.014, 0.004), DARK_WOOD, [x, y, z + 0.004], [0, 0, turn])
  const posts = [x0 + 0.02, xc, x1 - 0.02].map((x) => beam(0.035, h, x, yc))
  const diagonal = Math.atan2(h * 0.9, w / 2)
  const braces = [-1, 1].map((s) => beam(0.022, Math.hypot(h * 0.9, w / 2) * 0.55, xc + s * w * 0.26, yc, s * (Math.PI / 2 - diagonal) * -1 * -1))
  return [put(box(w, h, 0.03, 0.006), color, [xc, yc, z - 0.015]), beam(w, 0.035, xc, y0 + 0.018), beam(w, 0.035, xc, y1 - 0.018), beam(w, 0.03, xc, yc + h * 0.12), ...posts, ...braces]
}

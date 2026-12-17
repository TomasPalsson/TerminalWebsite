import { seededRandom } from '../../random'
import { skyDir, type Dir } from './starHillLook'
import type { Constellation } from './starHillSkills'

/** Radius of the layer, metres; it follows the camera, so it is only a matter of what hides behind what */
export const SKY_RADIUS = 60
/** Metres of the layer per unit of a figure, as radians */
const FIGURE = 0.21
/** Seconds each line takes to draw, and the gap between constellations starting */
export const LINE_SECONDS = 0.5
const STAGGER = 0.8
export const MAX_GROUPS = 8
/** The group index that never dims: shooting stars */
export const SHOOT_GROUP = MAX_GROUPS
export const SHOOT_POINTS = 14
const FILL_PER_FIGURE = 16

/** Compass bearing and height of each figure's centre, degrees: five round, one overhead, then two lower */
const SLOTS: [number, number][] = [[0, 48], [72, 50], [144, 48], [216, 50], [288, 48], [0, 86], [108, 27], [252, 27]]

export type Basis = { centre: Dir; right: Dir; up: Dir }

const cross = (a: Dir, b: Dir): Dir => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]
const unit = (v: Dir): Dir => {
  const l = Math.hypot(v[0], v[1], v[2]) || 1
  return [v[0] / l, v[1] / l, v[2] / l]
}

/** Frame of a figure: its centre, and which way is right and up as seen from inside the sky */
export function basisAt(azimuth: number, altitude: number): Basis {
  const centre = skyDir(azimuth, altitude)
  // Up is towards the zenith; overhead, towards the north
  const towards: Dir = altitude > 1.4 ? [0, 0, -1] : [0, 1, 0]
  const dot = centre[0] * towards[0] + centre[1] * towards[1] + centre[2] * towards[2]
  const up = unit([towards[0] - centre[0] * dot, towards[1] - centre[1] * dot, towards[2] - centre[2] * dot])
  // Looking out along `centre` with `up` above, right is centre x up
  return { centre, up, right: unit(cross(centre, up)) }
}

export const basisOf = (slot: number): Basis => basisAt((SLOTS[slot][0] * Math.PI) / 180, (SLOTS[slot][1] * Math.PI) / 180)

/** Point on the sky for figure coordinates (u, v), written into `out` at `at` */
export function place(b: Basis, u: number, v: number, out: Float32Array, at: number, radius = SKY_RADIUS) {
  const [x, y, z] = [b.centre[0] + (b.right[0] * u + b.up[0] * v) * FIGURE, b.centre[1] + (b.right[1] * u + b.up[1] * v) * FIGURE, b.centre[2] + (b.right[2] * u + b.up[2] * v) * FIGURE]
  const k = radius / Math.hypot(x, y, z)
  out[at] = x * k
  out[at + 1] = y * k
  out[at + 2] = z * k
}

/** When a figure starts and when its edge `k` starts, seconds after the touch */
export const figureStart = (group: number) => group * STAGGER
export const edgeStart = (group: number, k: number) => figureStart(group) + k * LINE_SECONDS * 0.9

export type SkyLayout = {
  bases: Basis[]
  starCount: number
  starPos: Float32Array
  starGroup: Float32Array
  starSize: Float32Array
  starPhase: Float32Array
  starDelay: Float32Array
  starKind: Float32Array
  lineCount: number
  linePos: Float32Array
  lineT: Float32Array
  lineGroup: Float32Array
  lineDelay: Float32Array
}

function allocate(groups: readonly Constellation[], bases: Basis[]): SkyLayout {
  const starCount = groups.reduce((n, c) => n + c.shape.stars.length + FILL_PER_FIGURE, 0) + SHOOT_POINTS
  const lineCount = groups.reduce((n, c) => n + c.shape.edges.length, 0)
  return {
    bases,
    starCount,
    starPos: new Float32Array(starCount * 3),
    starGroup: new Float32Array(starCount).fill(SHOOT_GROUP),
    starSize: new Float32Array(starCount),
    starPhase: new Float32Array(starCount),
    starDelay: new Float32Array(starCount),
    starKind: new Float32Array(starCount).fill(2),
    lineCount,
    linePos: new Float32Array(lineCount * 6),
    lineT: new Float32Array(lineCount * 2),
    lineGroup: new Float32Array(lineCount * 2),
    lineDelay: new Float32Array(lineCount * 2),
  }
}

type Cursor = { star: number; line: number }

/** The figure's own stars, each nudged a little off true, then the lines between them */
function addFigure(L: SkyLayout, c: Constellation, g: number, at: Cursor) {
  const random = seededRandom(g * 977 + 13)
  const first = at.star
  c.shape.stars.forEach(([u, v], i) => {
    const s = at.star++
    place(L.bases[g], u + (random() - 0.5) * 0.04, v + (random() - 0.5) * 0.04, L.starPos, s * 3)
    L.starGroup[s] = g
    L.starSize[s] = (i < c.skills.length ? 19 : 12) + random() * 5
    L.starPhase[s] = random() * 6.28
    L.starKind[s] = 0
    L.starDelay[s] = 99
  })
  c.shape.edges.forEach(([a, b], k) => {
    const start = edgeStart(g, k)
    const e = at.line++
    ;[a, b].forEach((star, end) => {
      // Lines follow the stars' own, nudged, places
      L.linePos.set(L.starPos.subarray((first + star) * 3, (first + star) * 3 + 3), e * 6 + end * 3)
      L.lineT[e * 2 + end] = end
      L.lineGroup[e * 2 + end] = g
      L.lineDelay[e * 2 + end] = start
    })
    // A star lights when the first line reaches it
    L.starDelay[first + a] = Math.min(L.starDelay[first + a], start)
    L.starDelay[first + b] = Math.min(L.starDelay[first + b], start + LINE_SECONDS)
  })
}

/** Faint stars scattered round a figure, so it sits in a sky and not on a blank page */
function addFill(L: SkyLayout, g: number, at: Cursor) {
  const random = seededRandom(g * 311 + 5)
  for (let i = 0; i < FILL_PER_FIGURE; i++) {
    const s = at.star++
    place(L.bases[g], (random() - 0.5) * 3.4, (random() - 0.5) * 3.2, L.starPos, s * 3)
    L.starGroup[s] = g
    L.starSize[s] = 3 + random() * 3
    L.starPhase[s] = random() * 6.28
    L.starKind[s] = 1
    L.starDelay[s] = figureStart(g) + random() * 2
  }
}

/** Every star and line of every figure, as flat arrays ready for the GPU. The shooting star's points trail the end. */
export function layoutSky(list: readonly Constellation[]): SkyLayout {
  const groups = list.slice(0, MAX_GROUPS)
  const L = allocate(groups, groups.map((_, i) => basisOf(i)))
  const at: Cursor = { star: 0, line: 0 }
  groups.forEach((c, g) => {
    addFigure(L, c, g, at)
    addFill(L, g, at)
  })
  return L
}

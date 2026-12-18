import { seededRandom } from '../../random'
import { PLACES, SEA_LEVEL, groundAt, noise2, shoreAt, slopeAt, smoothstep, type PlaceId } from '../terrain'
import { SPRUCE_H } from './woodSpruce'
import { BIRCH_H } from './woodBirch'
import { trailCircles, type Trail } from './woodTracks'
import { SNAG_PERCH } from './woodDeadwood'

/** The way through the wood, from the farm road to the elf rock */
export const PATH: [number, number][] = [[40, 26], [46, 35], [58, 50], [66, 60]]

export const SPRUCE_VARIANTS = 3
export const BIRCH_VARIANTS = 2
/** Groups of instances that are culled together: two halves of the wood, and the land west and east of it */
export const GROUPS = 4

export type Kind = 'spruce' | 'birch' | 'bush'
export type Tree = {
  kind: Kind
  variant: number
  group: number
  x: number
  z: number
  yaw: number
  tiltX: number
  tiltZ: number
  /** Width and height scale of the model */
  sxz: number
  sy: number
  /** Trunk radius for solids */
  r: number
  /** Can be shaken */
  shake: boolean
}
/** Scanned rocks come as a set of this many shapes (see woodStones.ts) */
export const ROCK_PARTS = 6
/** A rock: half its longest side, which of the set it is, how it lies and how much of its height is under the snow */
export type Rock = { x: number; z: number; r: number; part: number; yaw: number; tilt: number; sink: number; lone: boolean }
/** A stump: its radius at the cut, and how tall it stands for its width, 1 as scanned */
export type Stump = { x: number; z: number; radius: number; tall: number; yaw: number; lone: boolean }
export type Log = { x: number; z: number; yaw: number; length: number; radius: number; seed: number }
export type Snag = { x: number; z: number; yaw: number; seed: number }
export type Perch = { x: number; y: number; z: number; face: number }
export type WoodLayout = {
  trees: Tree[]
  rocks: Rock[]
  stumps: Stump[]
  logs: Log[]
  snags: Snag[]
  perches: Perch[]
  trails: Trail[]
}

type Circle = { x: number; z: number; r: number }

const segmentDist = (x: number, z: number, [ax, az]: [number, number], [bx, bz]: [number, number]) => {
  const [dx, dz] = [bx - ax, bz - az]
  const t = Math.min(1, Math.max(0, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz)))
  return Math.hypot(x - (ax + dx * t), z - (az + dz * t))
}

/** How far a point is from the path through the wood */
export function distToPath(x: number, z: number): number {
  return Math.min(...PATH.slice(1).map((p, i) => segmentDist(x, z, PATH[i], p)))
}

const LENGTHS = PATH.slice(1).map((p, i) => Math.hypot(p[0] - PATH[i][0], p[1] - PATH[i][1]))
const TOTAL = LENGTHS.reduce((a, b) => a + b, 0)

/** The point a fraction s along the path, its heading, and the unit vector to its left */
export function pathAt(s: number): { x: number; z: number; tx: number; tz: number } {
  let left = Math.min(1, Math.max(0, s)) * TOTAL
  let i = 0
  while (i < LENGTHS.length - 1 && left > LENGTHS[i]) left -= LENGTHS[i++]
  const [a, b] = [PATH[i], PATH[i + 1]]
  const [tx, tz] = [(b[0] - a[0]) / LENGTHS[i], (b[1] - a[1]) / LENGTHS[i]]
  return { x: a[0] + tx * left, z: a[1] + tz * left, tx, tz }
}

/** The wood proper: its middle and how far it reaches east and south of it */
export const WOOD_AT = { x: 60, z: 51, rx: 27, rz: 29 }
const woodNorm = (x: number, z: number) => Math.hypot((x - WOOD_AT.x) / WOOD_AT.rx, (z - WOOD_AT.z) / WOOD_AT.rz)

class Field {
  items: Circle[] = []
  free(x: number, z: number, r: number) {
    return this.items.every((c) => Math.hypot(c.x - x, c.z - z) >= c.r + r)
  }
  add(x: number, z: number, r: number) {
    this.items.push({ x, z, r })
  }
}

/** In the wood proper: off the farm, the elf rock and the path */
function woodSpot(x: number, z: number, clear: number): boolean {
  if (Math.hypot(x - PLACES.farm.x, z - PLACES.farm.z) < PLACES.farm.r + 5.5) return false
  if (Math.hypot(x - PLACES.elfrock.x, z - PLACES.elfrock.z) < PLACES.elfrock.r + 5.5) return false
  return distToPath(x, z) >= clear && groundAt(x, z) > SEA_LEVEL + 3
}

const PLACE_IDS = Object.keys(PLACES).filter((id) => id !== 'forest') as PlaceId[]
const CABIN_LINES = PLACE_IDS.filter((id) => id !== 'cabin').map((id): [[number, number], [number, number]] => [[PLACES.cabin.x, PLACES.cabin.z], [PLACES[id].x, PLACES[id].z]])

/** Off every place, every way from the cabin to one, the wood and its path, and the hill's north and east slopes where the sledge runs */
function openSpot(x: number, z: number, clear: number): boolean {
  if (Math.hypot(x, z) > 100 || Math.hypot(x - PLACES.cabin.x, z - PLACES.cabin.z) < 14) return false
  if (PLACE_IDS.some((id) => Math.hypot(x - PLACES[id].x, z - PLACES[id].z) < PLACES[id].r * 1.3 + 4)) return false
  if (woodNorm(x, z) < 1.25 || distToPath(x, z) < clear) return false
  if (CABIN_LINES.some(([a, b]) => segmentDist(x, z, a, b) < clear)) return false
  const hill = PLACES.sledhill
  return !(Math.hypot(x - hill.x, z - hill.z) < 36 && (z < hill.z + 4 || x > hill.x - 4))
}

/** Out in the open and inland, on ground no steeper than `steep` */
function loneSpot(x: number, z: number, clear: number, steep = 0.55): boolean {
  if (z < -25 || !openSpot(x, z, clear)) return false
  if (groundAt(x, z) < SEA_LEVEL + 3 || z < shoreAt(x) + 8) return false
  const [sx, sz] = slopeAt(x, z)
  return Math.hypot(sx, sz) < steep
}

/** How far up the beach from the waterline rocks lie */
export const BEACH = 9

/** On the beach: dry, within a few steps of the waterline */
function shoreSpot(x: number, z: number, clear: number): boolean {
  const up = z - shoreAt(x)
  return up > 1.5 && up < BEACH && groundAt(x, z) > SEA_LEVEL + 0.25 && openSpot(x, z, clear)
}

type Ctx = { random: () => number; field: Field }

const between = (c: Ctx, lo: number, hi: number) => lo + (hi - lo) * c.random()

function makeTree(c: Ctx, kind: Kind, x: number, z: number, variant: number, height: number, group: number, shake = false): Tree {
  const sy = height / (kind === 'birch' ? BIRCH_H : kind === 'spruce' ? SPRUCE_H : 1)
  const sxz = sy ** (kind === 'bush' ? 1 : 0.7) * between(c, 0.9, 1.12)
  const crooked = kind === 'bush' ? 0.03 : 0.045
  const r = kind === 'spruce' ? 0.24 * sxz + 0.05 : kind === 'birch' ? 0.07 * sxz + 0.05 : 0
  return { kind, variant, group, x, z, yaw: c.random() * 6.28, tiltX: (c.random() - 0.5) * 2 * crooked, tiltZ: (c.random() - 0.5) * 2 * crooked, sxz, sy, r, shake }
}

const pick = (c: Ctx, weights: number[]) => {
  let roll = c.random() * weights.reduce((a, b) => a + b, 0)
  return weights.findIndex((w) => (roll -= w) < 0)
}

/** What is placed first and by hand: the owls' dead trees, the trees to shake, the tracks and what they lead to */
function fixtures(c: Ctx, trees: Tree[], layout: WoodLayout) {
  const at = (s: number, off: number) => {
    const p = pathAt(s)
    return { ...p, x: p.x - p.tz * off, z: p.z + p.tx * off }
  }
  ;[[0.15, 6.2], [0.4, -6.4], [0.63, 6.0], [0.86, -6.0]].forEach(([s, off], i) => {
    const p = at(s, off)
    const t = pathAt(s)
    const yaw = Math.atan2(-t.tz, t.tx)
    layout.snags.push({ x: p.x, z: p.z, yaw, seed: i + 3 })
    c.field.add(p.x, p.z, 2.6)
    const [px, py, pz] = SNAG_PERCH
    const [c0, s0] = [Math.cos(yaw), Math.sin(yaw)]
    // The owl sits side on to the limb and looks away from the path
    layout.perches.push({ x: p.x + px * c0 + pz * s0, y: groundAt(p.x, p.z) + py, z: p.z - px * s0 + pz * c0, face: Math.atan2(-t.tz * Math.sign(off), t.tx * Math.sign(off)) })
  })
  ;[[0.22, 4.7], [0.33, -4.9], [0.5, 4.8], [0.66, -4.7], [0.78, 5.0]].forEach(([s, off]) => {
    const p = at(s, off)
    trees.push(makeTree(c, 'spruce', p.x, p.z, 0, between(c, 8, 9.5), p.z < 50 ? 0 : 1, true))
    c.field.add(p.x, p.z, 1.4)
  })
  const [fox, hare, bird] = [at(0.3, 11.5), at(0.12, -2.4), at(0.47, -3.4)]
  const foxEnd = at(0.3, -11.5)
  const trails: Trail[] = [
    { kind: 'fox', from: [fox.x, fox.z], to: [foxEnd.x, foxEnd.z], seed: 11 },
    { kind: 'hare', from: [hare.x, hare.z], to: [at(0.27, -2.4).x, at(0.27, -2.4).z], seed: 5 },
    { kind: 'bird', from: [bird.x - 1.4, bird.z - 0.6], to: [bird.x + 1.4, bird.z + 0.5], seed: 2 },
    { kind: 'mouse', from: [layout.snags[1].x + 6.8, layout.snags[1].z + 4.4], to: [layout.snags[1].x + 1.8, layout.snags[1].z - 0.6], seed: 8 },
  ]
  layout.trails.push(...trails)
  trails.forEach((t) => trailCircles(t).forEach((q) => c.field.add(q.x, q.z, q.r)))
  layout.logs.push({ x: foxEnd.x + (foxEnd.x - fox.x) * 0.05, z: foxEnd.z + (foxEnd.z - fox.z) * 0.05, yaw: 0.6, length: 3.2, radius: 0.24, seed: 4 })
  layout.logs.push({ x: trails[3].from[0] + 0.8, z: trails[3].from[1] + 0.7, yaw: 2.2, length: 2.6, radius: 0.2, seed: 9 })
  layout.stumps.push({ x: bird.x, z: bird.z, radius: 0.3, tall: 1.6, yaw: 1, lone: false })
}

const CAPS = { spruce: 112, birch: 36 }

/** The wood itself: dense inside, thinning to its edges, with glades */
function fillWood(c: Ctx, trees: Tree[]) {
  const have = { spruce: trees.length, birch: 0 }
  for (let tries = 0; tries < 60000 && (have.spruce < CAPS.spruce || have.birch < CAPS.birch); tries++) {
    const [x, z] = [between(c, WOOD_AT.x - WOOD_AT.rx - 2, WOOD_AT.x + WOOD_AT.rx + 2), between(c, WOOD_AT.z - WOOD_AT.rz - 2, WOOD_AT.z + WOOD_AT.rz + 2)]
    const n = woodNorm(x, z)
    const density = (1 - smoothstep(0.5, 1.0, n)) * (0.55 + 0.45 * noise2(x * 0.11, z * 0.11))
    if (c.random() > density) continue
    const kind = c.random() < 0.14 + 0.45 * smoothstep(0.45, 1, n) ? 'birch' : 'spruce'
    if (have[kind] >= CAPS[kind]) continue
    const r = kind === 'spruce' ? 1.25 : 0.9
    if (!woodSpot(x, z, kind === 'spruce' ? 4.7 : 4.4) || !c.field.free(x, z, r)) continue
    const group = z < 50 ? 0 : 1
    if (kind === 'spruce') {
      const height = Math.min(11, Math.max(4, 4.2 + 6.4 * (1 - n) ** 0.6 * (0.5 + 0.5 * c.random()) + 1.2 * c.random()))
      trees.push(makeTree(c, 'spruce', x, z, pick(c, [0.45, 0.3, 0.25 + 0.3 * n]), height, group))
    } else {
      trees.push(makeTree(c, 'birch', x, z, pick(c, [0.55, 0.45]), between(c, 3, 6), group))
    }
    c.field.add(x, z, r)
    have[kind]++
  }
}

/** Trees and bushes over the rest of the land, in loose groups */
function fillLone(c: Ctx, trees: Tree[]) {
  const centres: [number, number][] = []
  for (let i = 0; i < 400 && centres.length < 16; i++) {
    const [x, z] = [between(c, -100, 100), between(c, -25, 100)]
    if (loneSpot(x, z, 8)) centres.push([x, z])
  }
  const want = { spruce: 40, birch: 24, bush: 30 }
  const have = { spruce: 0, birch: 0, bush: 0 }
  for (let tries = 0; tries < 20000 && (have.spruce < want.spruce || have.birch < want.birch || have.bush < want.bush); tries++) {
    const [cx, cz] = centres[Math.floor(c.random() * centres.length)] ?? [0, 0]
    const [x, z] = [cx + (c.random() + c.random() - 1) * 14, cz + (c.random() + c.random() - 1) * 14]
    const kind: Kind = tries % 8 < 4 ? 'spruce' : tries % 8 < 6 ? 'birch' : 'bush'
    if (have[kind] >= want[kind] || !loneSpot(x, z, 6.5)) continue
    const r = kind === 'spruce' ? 1.6 : kind === 'birch' ? 1.1 : 0.9
    if (!c.field.free(x, z, r)) continue
    const height = kind === 'spruce' ? between(c, 4.5, 9.5) : kind === 'birch' ? between(c, 3, 5.8) : between(c, 0.7, 1.3)
    const variant = kind === 'spruce' ? [0, 2][pick(c, [0.5, 0.5])] : 0
    trees.push(makeTree(c, kind, x, z, variant, height, kind === 'bush' ? 0 : x < 20 ? 2 : 3))
    c.field.add(x, z, r)
    have[kind]++
  }
}

/** Juniper in the wood's understory, away from the path */
function fillUnderstory(c: Ctx, trees: Tree[]) {
  for (let tries = 0, n = 0; tries < 6000 && n < 30; tries++) {
    const [x, z] = [between(c, 33, 87), between(c, 22, 80)]
    if (c.random() > 1.1 - woodNorm(x, z) || !woodSpot(x, z, 3.4) || !c.field.free(x, z, 1.0)) continue
    trees.push(makeTree(c, 'bush', x, z, 0, between(c, 0.7, 1.35), 0))
    c.field.add(x, z, 1.0)
    n++
  }
}

const makeRock = (c: Ctx, x: number, z: number, r: number, lone: boolean): Rock => ({ x, z, r, part: Math.floor(c.random() * ROCK_PARTS), yaw: c.random() * 6.28, tilt: (c.random() - 0.5) * 0.35, sink: between(c, 0.22, 0.45), lone })

type Scatter = { count: number; lone: boolean; size: () => number; pick: () => [number, number]; ok: (x: number, z: number, s: number) => boolean }

/** Throws things over the land until enough have found a free spot that their rule allows */
function scatter(c: Ctx, { count, size, pick, ok }: Scatter, make: (x: number, z: number, s: number) => void) {
  for (let tries = 0, n = 0; tries < 8000 && n < count; tries++) {
    const [x, z] = pick()
    const s = size()
    if (!ok(x, z, s) || !c.field.free(x, z, s + 0.6)) continue
    make(x, z, s)
    c.field.add(x, z, s + 0.6)
    n++
  }
}

/** A big rock seldom lies alone: one or two small ones beside it, where the same rule lets them */
function addRock(c: Ctx, rocks: Rock[], x: number, z: number, r: number, lone: boolean, ok: Scatter['ok']) {
  rocks.push(makeRock(c, x, z, r, lone))
  for (let k = 0; r > 0.75 && k < 2; k++) {
    const [a, small] = [c.random() * 6.28, between(c, 0.22, 0.42)]
    const [nx, nz] = [x + Math.cos(a) * (r * 0.8 + small + 0.25), z + Math.sin(a) * (r * 0.8 + small + 0.25)]
    if (c.random() < 0.3 || !ok(nx, nz, small) || !c.field.free(nx, nz, small)) continue
    rocks.push(makeRock(c, nx, nz, small, lone))
    c.field.add(nx, nz, small + 0.3)
  }
}

function fillProps(c: Ctx, layout: WoodLayout) {
  const inWood = (): [number, number] => [between(c, 33, 87), between(c, 22, 80)]
  const anywhere = (): [number, number] => [between(c, -100, 100), between(c, -25, 100)]
  const beach = (): [number, number] => {
    const x = between(c, -95, 95)
    return [x, shoreAt(x) + between(c, 1.5, BEACH)]
  }
  const wooded = (x: number, z: number, s: number) => woodSpot(x, z, 2.6 + s) && c.random() < 1.2 - woodNorm(x, z)
  const rocks: Scatter[] = [
    { count: 22, lone: false, size: () => between(c, 0.4, 1.1), pick: inWood, ok: wooded },
    { count: 16, lone: true, size: () => between(c, 0.45, 1.5), pick: anywhere, ok: (x, z) => loneSpot(x, z, 5, 0.9) },
    { count: 16, lone: true, size: () => between(c, 0.35, 1.3), pick: beach, ok: (x, z) => shoreSpot(x, z, 5) },
  ]
  rocks.forEach((rule) => scatter(c, rule, (x, z, s) => addRock(c, layout.rocks, x, z, s, rule.lone, rule.ok)))
  const stumps: Scatter[] = [
    { count: 14, lone: false, size: () => between(c, 0.2, 0.4), pick: inWood, ok: wooded },
    { count: 6, lone: true, size: () => between(c, 0.22, 0.42), pick: anywhere, ok: (x, z) => loneSpot(x, z, 5) },
  ]
  stumps.forEach((rule) => scatter(c, rule, (x, z, s) => layout.stumps.push({ x, z, radius: s, tall: between(c, 1.2, 1.9), yaw: c.random() * 6.28, lone: rule.lone })))
  scatter(c, { count: 8, lone: false, size: () => between(c, 0.12, 0.26), pick: inWood, ok: wooded }, (x, z, s) =>
    layout.logs.push({ x, z, yaw: c.random() * 3.14, length: between(c, 2.2, 4.4), radius: s, seed: layout.logs.length + 7 })
  )
}

let cached: WoodLayout | null = null

/** Where everything stands. Always the same. */
export function layoutWood(): WoodLayout {
  if (cached) return cached
  const c: Ctx = { random: seededRandom(20250117), field: new Field() }
  const layout: WoodLayout = { trees: [], rocks: [], stumps: [], logs: [], snags: [], perches: [], trails: [] }
  fixtures(c, layout.trees, layout)
  fillWood(c, layout.trees)
  fillUnderstory(c, layout.trees)
  fillLone(c, layout.trees)
  fillProps(c, layout)
  cached = layout
  return layout
}

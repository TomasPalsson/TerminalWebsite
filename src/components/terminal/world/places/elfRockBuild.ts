import * as THREE from 'three'
import { tube } from '../../room/geometry'
import { bellPieces, doorPieces, lanternPieces, postPieces, windowPieces } from './elfRockDoors'
import { FAR_CELL, frontAt, rockGeometry } from './elfRockField'
import { boulderShapes, treadShapes, withStones } from './elfRockStones'
import { ICE, ball, bake, lit, pebble, put, type Piece, type Vec3 } from './elfRockGeo'
import { plan, type Placed, type Door, type Plan } from './elfRockLayout'
import { MUSHROOMS, fernCrown, fernSpots, mushroomCap, mushroomStems, stoneRing } from './elfRockPlants'
import { KIND, drops, fireflies, glints, halo, pool, shade, smoke, spores, spriteGeometry, trodden, type Sprite } from './elfRockSprites'
import { balcony, chimney, facade, icicles, mill, ropeBridge, stairRail, treadsOf, washing } from './elfRockVillage'
import { bulbCaps, lightStrings, trees } from './elfRockTrees'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'

/** Where the village's touchable things are, in rock space */
export type Spots = { door: Vec3; doorYaw: number; bell: Vec3; mushrooms: Vec3[]; stone: Vec3; lamp: Vec3 }

export type Rock = {
  rock: THREE.BufferGeometry
  /** The rock for seeing from far off: larger faces, the boulders not rounded, no treads on the stairs */
  rockFar: THREE.BufferGeometry
  village: THREE.BufferGeometry
  /** The village's pieces are in order of size, largest first: how large each is, and how many corners there are up to and with it */
  sizes: Float32Array
  ends: Uint32Array
  glow: THREE.BufferGeometry
  ferns: THREE.BufferGeometry
  sprites: THREE.BufferGeometry
  flow: Vec3[]
  spots: Spots
}

const STONE_AT: Vec3 = [0, 0, 2.55]

/** Lantern posts along the way to the door, as [x, z] */
const POSTS: [number, number][] = [[-0.62, 2.0], [0.7, 1.95], [-0.45, 3.15], [0.6, 3.25]]

/** A point out from the wall at (x, y), along the wall's own horizontal normal */
function out(plan: Plan, x: number, y: number, d: number): Vec3 {
  const { at, normal } = frontAt(plan.field, x, y)
  const len = Math.hypot(normal[0], normal[2]) || 1
  return [at[0] + (normal[0] / len) * d, at[1], at[2] + (normal[2] / len) * d]
}

/** Beside a door, in its own frame: dx along the wall, dy up, dz out */
const beside = (d: Placed<Door>, dx: number, dy: number, dz: number): Vec3 => [d.at[0] + dx * Math.cos(d.yaw) + dz * Math.sin(d.yaw), d.at[1] + dy, d.at[2] - dx * Math.sin(d.yaw) + dz * Math.cos(d.yaw)]

/** Doors, windows, lanterns and the bell, with the things they light */
function wallThings(p: Plan) {
  const village: Piece[] = []
  const glow: Piece[] = []
  ;[...p.doors.map(doorPieces), ...p.windows.map(windowPieces)].forEach((built) => {
    village.push(...built.village)
    glow.push(...built.glow)
  })
  const lamps = p.doors.map((d) => ({ at: beside(d, d.w * 0.78, d.h * 0.8, 0.04), yaw: d.yaw }))
  lamps.forEach(({ at, yaw }) => {
    const built = lanternPieces(at, yaw)
    village.push(...built.village)
    glow.push(...built.glow)
  })
  const first = p.doors[0]
  const bell = beside(first, -first.w * 0.8, first.h * 0.75, 0.035)
  village.push(...bellPieces(bell, first.yaw))
  return { village, glow, lamps, bell, door: beside(first, 0, first.h * 0.45, 0.06) }
}

/** What clings to the rock: stairs, balcony, washing, chimneys, bridge, mill */
function onRock(p: Plan) {
  const { field } = p
  const chimneys = [chimney(field, -0.25, -0.4, 0.24), chimney(field, 1.05, -0.6, 0.2), chimney(field, 1.5, 0.15, 0.18)]
  const wheel = mill(field, 1.6, 0.62)
  const line = washing(out(p, -0.42, 1.97, 0.19), out(p, 0.2, 2.02, 0.1))
  const treads = treadsOf(field, [0.62, 0], [1.05, 0.98], 8)
  const pieces = [
    ...stairRail(treads),
    ...facade(field, [-1.15, 0.2], [0.02, 0.78], '#6a8a76'),
    ...balcony(field, -0.8, 1.9, 0.7),
    ...line,
    ...chimneys.flatMap((c) => c.pieces),
    ...ropeBridge(out(p, 0.3, 2.12, 0.04), out(p, 1.0, 2.25, 0.04)),
    ...wheel.pieces,
    put(tube(wheel.path.slice(0, 3), 0.005, 5, 10), ICE),
    ...facade(field, [-0.4, 1.3], [1.03, 1.82], '#8f765a'),
    ...facade(field, [-1.45, 0.15], [1.93, 2.62], '#72808c'),
    ...icicles(field, -0.45, 1.35, 1.02, 16, 3),
    ...icicles(field, -1.4, 0.45, 1.92, 14, 4),
    ...icicles(field, -1.1, 0.15, 0, 12, 5),
  ]
  return { pieces, treads, smokeAt: chimneys.map((c) => c.top), flow: wheel.path }
}

function groundThings() {
  const strings = lightStrings()
  const stems = mushroomStems()
  const stone = put(pebble(0.3, 0.09, 0.24, 9, 0.55, 2), '#6a6a70', [STONE_AT[0], 0.02, STONE_AT[2]], [0, 0.3, 0.015])
  const posts = POSTS.map(postPieces)
  const pieces = [...trees(), ...strings.wire, ...bulbCaps(strings.bulbs), ...stoneRing(), ...stems, stone, ...posts.flatMap((p) => p.village)]
  return { pieces, bulbs: strings.bulbs, flames: posts.flatMap((p) => p.glow) }
}

function glowList(bulbs: Vec3[], flames: Piece[]): Piece[] {
  const caps = MUSHROOMS.flatMap((m, i) => lit(mushroomCap(m, i), 10 + i))
  const beads = bulbs.map((b) => put(ball(0.011, 6, 4), '#ffe0a0', b))
  return [...caps, ...beads, ...flames]
}

function spriteList(p: Plan, smokeAt: Vec3[], lamps: { at: Vec3; yaw: number }[], bulbs: Vec3[]): Sprite[] {
  const walls = p.windows.map((w) => {
    const [c, s] = [Math.cos(w.yaw), Math.sin(w.yaw)]
    return pool([w.at[0] + s * 0.02, w.at[1], w.at[2] + c * 0.02], [c, 0, -s], [0, 1, 0], w.r * 6, w.win)
  })
  const ground = pool([0.55, 0.012, 2.3], [1, 0, 0], [0, 0, -1], 0.9, 1)
  return [
    shade([1.1, 0, 0], [0, 0, -0.9], 3.6),
    ...trodden(),
    ...fireflies(),
    ...glints(),
    ...smokeAt.flatMap((t) => smoke(t)),
    ...drops(),
    ...walls,
    ground,
    ...lamps.map((l, i) => halo([l.at[0], l.at[1] + 0.03, l.at[2]], i * 0.3)),
    ...bulbs.map((b, i) => halo(b, i * 0.137 + 0.5, 0.045)),
    ...POSTS.flatMap(([x, z], i) => [halo([x, 0.2, z], i * 0.41 + 0.2, 0.1), pool([x, 0.012, z], [1, 0, 0], [0, 0, -1], 0.55, 0)]),
    ...MUSHROOMS.map((m, i): Sprite => ({ kind: KIND.blue, at: [m.at[0], m.height + 0.02, m.at[2]], seed: i, id: i, size: 0.2 })),
    ...MUSHROOMS.flatMap((m, i) => spores([m.at[0], m.height + 0.05, m.at[2]], i)),
  ]
}

const SIZE = new THREE.Vector3()
const cornersOf = (shape: THREE.BufferGeometry) => (shape.index ? shape.index.count : shape.attributes.position.count)
function sizeOf(piece: Piece): number {
  if (!piece.shape.boundingBox) piece.shape.computeBoundingBox()
  return (piece.shape.boundingBox as THREE.Box3).clone().applyMatrix4(piece.m).getSize(SIZE).length()
}

/** The village with its largest pieces first, so that drawing only the first so many corners leaves the smallest pieces out */
export function villageBySize(pieces: Piece[]): Pick<Rock, 'village' | 'sizes' | 'ends'> {
  const sized = pieces.map((piece) => ({ piece, size: sizeOf(piece) })).sort((a, b) => b.size - a.size)
  let corners = 0
  const ends = Uint32Array.from(sized, ({ piece }) => (corners += cornersOf(piece.shape)))
  return { village: bake(sized.map(({ piece }) => piece)), sizes: Float32Array.from(sized, ({ size }) => size), ends }
}

/** How many corners draw every piece at least `least` across */
export function cornersOfSize({ sizes, ends }: Pick<Rock, 'sizes' | 'ends'>, least: number): number {
  let [lo, hi] = [0, sizes.length]
  while (lo < hi) {
    const mid = (lo + hi) >> 1
    if (sizes[mid] >= least) lo = mid + 1
    else hi = mid
  }
  return lo ? ends[lo - 1] : 0
}

/**
 * Builds every geometry of the place once; none of it changes afterwards. `shapes` are the scanned rocks
 * (woodStones' `unitShapes`); without them the rock is its own smooth skin and the stairs have no treads.
 */
export function buildElfRock(shapes: THREE.BufferGeometry[] = []): Rock {
  const p = plan()
  const wall = wallThings(p)
  const rocky = onRock(p)
  const ground = groundThings()
  const ferns = mergeGeometries(fernSpots().flatMap(({ at, size }, i) => fernCrown(at, size, i + 3)))
  return {
    rock: withStones(rockGeometry(p.pockets), shapes.length ? [...boulderShapes(shapes), ...treadShapes(shapes, rocky.treads)] : []),
    rockFar: withStones(rockGeometry(p.pockets, FAR_CELL), shapes.length ? boulderShapes(shapes, false) : []),
    ...villageBySize([...wall.village, ...rocky.pieces, ...ground.pieces]),
    glow: bake([...wall.glow, ...glowList(ground.bulbs, ground.flames)]),
    ferns,
    sprites: spriteGeometry(spriteList(p, rocky.smokeAt, wall.lamps, ground.bulbs)),
    flow: rocky.flow,
    spots: { door: wall.door, doorYaw: p.doors[0].yaw, bell: wall.bell, mushrooms: MUSHROOMS.map((m) => [m.at[0], m.height / 2, m.at[2]] as Vec3), stone: STONE_AT, lamp: beside(p.doors[0], 0.1, 0.25, 0.4) },
  }
}


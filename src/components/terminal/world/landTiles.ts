import * as THREE from 'three'
import { SEA_LEVEL, groundAt } from './terrain'

/**
 * The land as shapes. It is cut into tiles so that what is behind the walker is not drawn, and every tile has a
 * second, lighter set of triangles over the same corners, which leaves corners out only where the land is so even
 * that it cannot show (`lightIndex`), and is drawn from where a walker is too far off to tell. Four tiles make a
 * block, which from further off is drawn in one go; and tiles that lie wholly under the sea are not made at all.
 */

export const SIZE = 288
/** Tiles along one side of the land, cells along one side of a tile */
export const TILES = 8
export const CELLS = 40
export const STEP = SIZE / TILES / CELLS
const SPAN = SIZE / TILES
/** A block is two tiles by two */
const BLOCKS = TILES / 2
const ROW = 2 * CELLS + 1

/** One tile: where its middle is, and its two sets of triangles */
export type Tile = { x: number; z: number; full: THREE.BufferGeometry; light: THREE.BufferGeometry }
/** A block of up to four tiles and the one shape that draws them all from far off */
export type Block = { x: number; z: number; tiles: Tile[]; far: THREE.BufferGeometry }

/** Which corner of the block's grid is corner (i, j) of the tile at (ti, tj) in it */
const corner = (ti: number, tj: number, i: number, j: number) => (tj * CELLS + j) * ROW + ti * CELLS + i

/** Every cell of a tile as two triangles */
export function fullIndex(ti: number, tj: number): number[] {
  const index: number[] = []
  for (let j = 0; j < CELLS; j++)
    for (let i = 0; i < CELLS; i++) {
      const [a, b, c, d] = [corner(ti, tj, i, j), corner(ti, tj, i + 1, j), corner(ti, tj, i, j + 1), corner(ti, tj, i + 1, j + 1)]
      index.push(a, c, b, b, c, d)
    }
  return index
}

export type Grid = { position: Float32Array; normal: Float32Array }

/** How far a lighter shape may stray from the land (metres) and how much it may turn the surface */
export type Leave = { stray: number; turn: number }
/** From 28 m off 2 cm is under a pixel on a large screen, and so are 4.5 cm from 60 m, where a block is drawn in one go */
export const LIGHT: Leave = { stray: 0.02, turn: 0.03 }
export const FAR: Leave = { stray: 0.045, turn: 0.05 }

/** Whether leaving out corner `mid`, which lies half way between corners a and b, would show */
function strays({ position, normal }: Grid, mid: number, a: number, b: number, leave: Leave): boolean {
  if (Math.abs(position[mid * 3 + 1] - (position[a * 3 + 1] + position[b * 3 + 1]) / 2) > leave.stray) return true
  for (let n = 0; n < 3; n++) if (Math.abs(normal[mid * 3 + n] - (normal[a * 3 + n] + normal[b * 3 + n]) / 2) > leave.turn) return true
  return false
}

/**
 * The lighter tile. Its cells are taken two by two: where the land is even enough that the five corners in the
 * middle of such a square can be left out without it showing, the square is drawn in two triangles instead of
 * eight. A square whose neighbour keeps its corners, or which lies on the rim of the tile, keeps the corner they
 * share and is drawn as a fan round its middle: so no crack opens, inside the tile or between two.
 */
export function lightIndex(grid: Grid, ti: number, tj: number, leave: Leave = LIGHT): number[] {
  const at = (i: number, j: number) => corner(ti, tj, i, j)
  const half = CELLS / 2
  const even = new Uint8Array(half * half)
  for (let q = 0; q < half * half; q++) {
    const [i, j] = [(q % half) * 2, Math.floor(q / half) * 2]
    const sides = [[at(i, j + 1), at(i, j), at(i, j + 2)], [at(i + 2, j + 1), at(i + 2, j), at(i + 2, j + 2)], [at(i + 1, j), at(i, j), at(i + 2, j)], [at(i + 1, j + 2), at(i, j + 2), at(i + 2, j + 2)]]
    const middle = strays(grid, at(i + 1, j + 1), at(i + 2, j), at(i, j + 2), leave) || strays(grid, at(i + 1, j + 1), at(i, j), at(i + 2, j + 2), leave)
    even[q] = !middle && sides.every(([mid, a, b]) => !strays(grid, mid, a, b, leave)) ? 1 : 0
  }
  const isEven = (bi: number, bj: number) => bi >= 0 && bj >= 0 && bi < half && bj < half && even[bj * half + bi] === 1
  const index: number[] = []
  for (let q = 0; q < half * half; q++) {
    const [bi, bj] = [q % half, Math.floor(q / half)]
    const [i, j] = [bi * 2, bj * 2]
    if (!even[q]) {
      for (let c = 0; c < 4; c++) {
        const [ci, cj] = [i + (c % 2), j + Math.floor(c / 2)]
        index.push(at(ci, cj), at(ci, cj + 1), at(ci + 1, cj), at(ci + 1, cj), at(ci, cj + 1), at(ci + 1, cj + 1))
      }
      continue
    }
    const [west, east, north, south] = [!isEven(bi - 1, bj), !isEven(bi + 1, bj), !isEven(bi, bj - 1), !isEven(bi, bj + 1)]
    if (!west && !east && !north && !south) {
      index.push(at(i, j), at(i, j + 2), at(i + 2, j), at(i + 2, j), at(i, j + 2), at(i + 2, j + 2))
      continue
    }
    const round = [at(i, j), ...(west ? [at(i, j + 1)] : []), at(i, j + 2), ...(south ? [at(i + 1, j + 2)] : []), at(i + 2, j + 2), ...(east ? [at(i + 2, j + 1)] : []), at(i + 2, j), ...(north ? [at(i + 1, j)] : [])]
    round.forEach((p, k) => index.push(at(i + 1, j + 1), p, round[(k + 1) % round.length]))
  }
  return index
}

/** Heights and normals of a block's corners; a border of one cell gives the normals at the seams their neighbours */
export function blockGrid(x0: number, z0: number): Grid {
  const wide = ROW + 2
  const heights = new Float32Array(wide * wide)
  for (let j = 0; j < wide; j++) for (let i = 0; i < wide; i++) heights[j * wide + i] = groundAt(x0 + (i - 1) * STEP, z0 + (j - 1) * STEP)
  const at = (i: number, j: number) => heights[(j + 1) * wide + i + 1]
  const [position, normal] = [new Float32Array(ROW * ROW * 3), new Float32Array(ROW * ROW * 3)]
  const v = new THREE.Vector3()
  for (let j = 0; j < ROW; j++)
    for (let i = 0; i < ROW; i++) {
      const k = (j * ROW + i) * 3
      position.set([x0 + i * STEP, at(i, j), z0 + j * STEP], k)
      v.set(at(i - 1, j) - at(i + 1, j), 2 * STEP, at(i, j - 1) - at(i, j + 1)).normalize().toArray(normal, k)
    }
  return { position, normal }
}

/** The ball a tile is culled by: round its own corners, not the block's */
function ballOf({ position }: Grid, ti: number, tj: number): THREE.Sphere {
  const box = new THREE.Box3()
  const v = new THREE.Vector3()
  for (let j = 0; j <= CELLS; j++) for (let i = 0; i <= CELLS; i++) box.expandByPoint(v.fromArray(position, corner(ti, tj, i, j) * 3))
  return box.getBoundingSphere(new THREE.Sphere())
}

/** From this far off a tile is drawn lighter, and a block of four in one go */
export const LIGHT_FROM = 28
export const BLOCK_FROM = 60

function shape(position: THREE.BufferAttribute, normal: THREE.BufferAttribute, index: THREE.BufferAttribute, ball: THREE.Sphere): THREE.BufferGeometry {
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', position)
  g.setAttribute('normal', normal)
  g.setIndex(index)
  g.boundingSphere = ball
  return g
}

function blockOf(bi: number, bj: number, full: THREE.BufferAttribute[]): Block | null {
  const [x0, z0] = [-SIZE / 2 + bi * 2 * SPAN, -SIZE / 2 + bj * 2 * SPAN]
  const grid = blockGrid(x0, z0)
  const [position, normal] = [new THREE.BufferAttribute(grid.position, 3), new THREE.BufferAttribute(grid.normal, 3)]
  const tiles: Tile[] = []
  const far: number[] = []
  for (let t = 0; t < 4; t++) {
    const [ti, tj] = [t % 2, Math.floor(t / 2)]
    if (highest(grid, ti, tj) < SEA_LEVEL - 0.05) continue
    const ball = ballOf(grid, ti, tj)
    const light = lightIndex(grid, ti, tj)
    tiles.push({ x: x0 + (ti + 0.5) * SPAN, z: z0 + (tj + 0.5) * SPAN, full: shape(position, normal, full[t], ball), light: shape(position, normal, new THREE.BufferAttribute(new Uint16Array(light), 1), ball.clone()) })
    for (const k of lightIndex(grid, ti, tj, FAR)) far.push(k)
  }
  if (!tiles.length) return null
  const ball = tiles.reduce((all, tile) => all.union(tile.full.boundingSphere as THREE.Sphere), (tiles[0].full.boundingSphere as THREE.Sphere).clone())
  return { x: x0 + SPAN, z: z0 + SPAN, tiles, far: shape(position, normal, new THREE.BufferAttribute(new Uint16Array(far), 1), ball) }
}

/** The highest corner of a tile */
function highest({ position }: Grid, ti: number, tj: number): number {
  let top = -Infinity
  for (let j = 0; j <= CELLS; j++) for (let i = 0; i <= CELLS; i++) top = Math.max(top, position[corner(ti, tj, i, j) * 3 + 1])
  return top
}

/** All of the land above the sea, in blocks of tiles */
export function landBlocks(): Block[] {
  const full = [0, 1, 2, 3].map((t) => new THREE.BufferAttribute(new Uint16Array(fullIndex(t % 2, Math.floor(t / 2))), 1))
  const blocks: Block[] = []
  for (let bj = 0; bj < BLOCKS; bj++)
    for (let bi = 0; bi < BLOCKS; bi++) {
      const block = blockOf(bi, bj, full)
      if (block) blocks.push(block)
    }
  return blocks
}

/** How far a walker at (x, z) is from the nearest point of a square of side `side` round (cx, cz) */
export const offSquare = (x: number, z: number, cx: number, cz: number, side: number) => Math.hypot(Math.max(0, Math.abs(x - cx) - side / 2), Math.max(0, Math.abs(z - cz) - side / 2))

export const TILE_SPAN = SPAN

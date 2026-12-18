import * as THREE from 'three'
import { keep } from './strike'
import { WOOD_AT } from './places/woodLayout'
import { PLACES, SEA_LEVEL, WORLD_RADIUS, groundAt, noise2, smoothstep } from './terrain'

/**
 * Where the wind keeps the ground bare. The same wind that packs the snow (landShader's `downwind`) scours whatever
 * faces it and every crest it crosses, and drops what it took in the lee: so heath shows on the north-west faces of
 * the hills and along their brows, in patches, and never on level ground or where somebody sledges.
 * One map, worked out once: the land's shader reads it as a picture (red: how bare, 0.5 is the edge of the snow;
 * green: how hard the wind has combed the snow there) and the ground cover asks it where to stand.
 */

/** Side of the square of land the map covers, and how many points it has across: one every 1.1 m */
export const HEATH_SIZE = 288
export const HEATH_GRID = 256
const CELL = HEATH_SIZE / HEATH_GRID
/** Which way the wind goes, east and south: down the fjord from the north-west */
export const WIND: [number, number] = [0.94, 0.34]
/** Above this the ground shows through; from `THIN` up the snow is thin enough for tips to stand out of it */
export const BARE = 0.5
export const THIN = 0.36

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v))
/** How far apart the points are that a crest is measured between, in points of the map */
const SPAN = 3
const EDGE = SPAN

export type Heath = {
  /** How bare, 0..1, a number for every point of the map, row by row from the north-west corner */
  bare: Float32Array
  /** How hard the snow is combed, 0..1, likewise */
  combed: Float32Array
  /** How bare the ground is at a spot, between the points */
  at: (x: number, z: number) => number
}

/** The slope's own sledge run is kept white from top to bottom */
function sledged(x: number, z: number): number {
  const hill = PLACES.sledhill
  const off = Math.hypot(x - hill.x, z - hill.z)
  return smoothstep(40, 32, off) * Math.max(smoothstep(hill.z + 8, hill.z + 2, z), smoothstep(hill.x - 8, hill.x - 2, x))
}

const YARDS = Object.values(PLACES)

/**
 * Snow is left lying on the bank round every place (levelled ground ends in one, and a ring of heath would draw it),
 * under the trees of the wood, and on the mountains that close the land in, which are rock's to keep bare
 */
function sheltered(x: number, z: number): number {
  let open = smoothstep(WORLD_RADIUS + 2, WORLD_RADIUS - 18, Math.hypot(x, z))
  open *= smoothstep(0.85, 1.15, Math.hypot((x - WOOD_AT.x) / WOOD_AT.rx, (z - WOOD_AT.z) / WOOD_AT.rz))
  for (const p of YARDS) open *= smoothstep(p.r * 1.3, p.r * 2.1, Math.hypot(x - p.x, z - p.z))
  return 1 - open
}

/** How bare one point is, from the heights round it (`h` is the grid of them, `wide` across, `k` the point's own) */
function bareAt(h: Float32Array, wide: number, k: number, x: number, z: number): number {
  const [sx, sz] = [(h[k + 1] - h[k - 1]) / (2 * CELL), (h[k + wide] - h[k - wide]) / (2 * CELL)]
  const steep = 1 - 1 / Math.sqrt(1 + sx * sx + sz * sz)
  // Rising downwind is facing the wind; standing above what lies around is a crest
  const facing = sx * WIND[0] + sz * WIND[1]
  const crest = h[k] - (h[k - SPAN] + h[k + SPAN] + h[k - SPAN * wide] + h[k + SPAN * wide]) / 4
  const patch = noise2(x * 0.045 + 4, z * 0.045 + 9) * 0.7 + noise2(x * 0.16 + 31, z * 0.16 + 2) * 0.3
  const blown = patch + clamp(facing * 0.75, -0.3, 0.3) + clamp(crest * 0.7, -0.2, 0.3) - 0.09
  // Level ground holds its snow, and so does the shore, where the shingle has its own way of showing
  const holds = smoothstep(0.008, 0.03, steep + Math.max(0, crest) * 0.04) * smoothstep(SEA_LEVEL + 1.1, SEA_LEVEL + 2.2, h[k])
  return clamp(blown, 0, 1) * holds * (1 - sledged(x, z)) * (1 - sheltered(x, z))
}

function workOut(): Heath {
  const wide = HEATH_GRID + 2 * EDGE
  const h = new Float32Array(wide * wide)
  const spot = (i: number) => ((i - EDGE + 0.5) / HEATH_GRID - 0.5) * HEATH_SIZE
  for (let j = 0; j < wide; j++) for (let i = 0; i < wide; i++) h[j * wide + i] = groundAt(spot(i), spot(j))
  const bare = new Float32Array(HEATH_GRID * HEATH_GRID)
  const combed = new Float32Array(HEATH_GRID * HEATH_GRID)
  for (let j = 0; j < HEATH_GRID; j++)
    for (let i = 0; i < HEATH_GRID; i++) {
      const [x, z] = [spot(i + EDGE), spot(j + EDGE)]
      bare[j * HEATH_GRID + i] = bareAt(h, wide, (j + EDGE) * wide + i + EDGE, x, z)
      combed[j * HEATH_GRID + i] = noise2(x * 0.045 + 4, z * 0.045 + 9)
    }
  const read = (i: number, j: number) => bare[clamp(j, 0, HEATH_GRID - 1) * HEATH_GRID + clamp(i, 0, HEATH_GRID - 1)]
  const at = (x: number, z: number) => {
    const [u, v] = [(x / HEATH_SIZE + 0.5) * HEATH_GRID - 0.5, (z / HEATH_SIZE + 0.5) * HEATH_GRID - 0.5]
    const [i, j] = [Math.floor(u), Math.floor(v)]
    const [a, b] = [u - i, v - j]
    return (read(i, j) * (1 - a) + read(i + 1, j) * a) * (1 - b) + (read(i, j + 1) * (1 - a) + read(i + 1, j + 1) * a) * b
  }
  return { bare, combed, at }
}

let known: Heath | null = null
let picture: THREE.DataTexture | null = null

/** The map itself: worked out the first time it is asked for, the same ever after */
export function heath(): Heath {
  known ??= workOut()
  return known
}

/** The map as the picture the land's shader reads, kept for every visit */
export function heathPicture(): THREE.DataTexture {
  if (picture) return picture
  const { bare, combed } = heath()
  const data = new Uint8Array(bare.length * 4)
  for (let k = 0; k < bare.length; k++) data.set([Math.round(bare[k] * 255), Math.round(combed[k] * 255), 0, 255], k * 4)
  picture = new THREE.DataTexture(data, HEATH_GRID, HEATH_GRID, THREE.RGBAFormat)
  picture.wrapS = picture.wrapT = THREE.ClampToEdgeWrapping
  picture.minFilter = picture.magFilter = THREE.LinearFilter
  picture.needsUpdate = true
  return keep(picture)
}

import * as THREE from 'three'
import { seededRandom } from '../../random'
import { noise2 } from '../terrain'
import { COLUMN, topOf, type Cell } from './puffinsLayout'

/**
 * One basalt column as lava leaves it. It did not cool in one piece: every half metre or so it cracked across, and
 * each length sits in the one below as a ball in a socket, a little off true, a little wider or narrower. So a
 * column is a pile of drums with a dark joint between each two. Its top is worn round at the edge. All of them lean
 * the way the flow cooled, each a little differently. Only as much of a column as its neighbours leave in sight is
 * built in drums; what is hidden among them is one plain length.
 */

/** How far the columns go down under the snow or the water they stand in */
export const ROOT = 1.1
/** How much a joint is cut in, as a share of the column's width, and how high the cut is */
const JOINT = { cut: 0.075, tall: 0.035 }
/** The edge of a top is worn off this far in and down */
const WORN = { cut: 0.1, tall: 0.05 }

type Vec3 = [number, number, number]
/** A level across a column: how high, how wide, how far off the middle, how far turned */
type Ring = { y: number; r: number; dx: number; dz: number; turn: number }

/** The six columns round one: the honeycomb's odd rows stand half a step south */
export function neighbours({ i, j }: Cell): Cell[] {
  const side = i & 1 ? 1 : -1
  return [{ i, j: j - 1 }, { i, j: j + 1 }, { i: i - 1, j }, { i: i + 1, j }, { i: i - 1, j: j + side }, { i: i + 1, j: j + side }]
}

/** How high above its own foot a column first shows over the lowest of its neighbours; below its root if one side stands open */
export function bareFrom(cell: Cell): number {
  return Math.min(...neighbours(cell).map((n) => topOf(n) ?? -ROOT))
}

/**
 * Which way the columns lean at a spot, as metres across for every metre down from the top: they fan, as they do
 * where the flow cooled from more than one side, and no column quite agrees with the next.
 */
export function leanAt(x: number, z: number): [number, number] {
  return [(noise2(x * 0.16 + 3, z * 0.16) - 0.5) * 0.11 + (noise2(x * 2.3, z * 2.3 + 9) - 0.5) * 0.02, (noise2(x * 0.16, z * 0.16 + 14) - 0.5) * 0.09 + (noise2(x * 2.3 + 5, z * 2.3) - 0.5) * 0.02]
}

/** Where the joints are, from the top down, as heights above the foot: as far down as the column shows */
export function jointsOf(top: number, bare: number, random: () => number): number[] {
  const out: number[] = []
  for (let y = top - (0.35 + random() * 0.6); y > Math.max(bare - 0.3, -ROOT + 0.3); y -= 0.4 + random() * 0.75) out.push(y)
  return out
}

/** The levels of a column from the root up: a plain length to the first joint, then drum on drum, then the worn top */
function rings(top: number, joints: number[], random: () => number): Ring[] {
  const out: Ring[] = [{ y: -ROOT, r: 1.01, dx: 0, dz: 0, turn: 0 }]
  let drum = { r: 1, dx: 0, dz: 0, turn: 0 }
  for (const y of [...joints].reverse()) {
    out.push({ ...drum, y: y - JOINT.tall }, { ...drum, y, r: drum.r - JOINT.cut })
    // The next drum up sits a little off the one below
    drum = { r: 0.95 + random() * 0.07, dx: (random() - 0.5) * 0.035, dz: (random() - 0.5) * 0.035, turn: (random() - 0.5) * 0.07 }
    out.push({ ...drum, y, r: drum.r - JOINT.cut }, { ...drum, y: y + JOINT.tall })
  }
  out.push({ ...drum, y: top - WORN.tall }, { ...drum, y: top, r: drum.r - WORN.cut })
  return out
}

/** The six corners of a level, leaning with the column: `lean` moves what is lower further */
function corners(ring: Ring, top: number, lean: [number, number], slope: [number, number]): Vec3[] {
  return Array.from({ length: 6 }, (_, k): Vec3 => {
    const a = (k / 6) * Math.PI * 2 + ring.turn
    const [x, z] = [Math.cos(a) * COLUMN * ring.r + ring.dx, Math.sin(a) * COLUMN * ring.r + ring.dz]
    const down = top - ring.y
    // Neither the top nor any joint is quite level
    const y = ring.y + (x * slope[0] + z * slope[1]) * (ring.y > -ROOT ? 1 : 0)
    return [x + lean[0] * down, y, z + lean[1] * down]
  })
}

/** One column standing on the origin of its foot: `top` above it, in sight from `bare` up */
export function column(cell: Cell & { x: number; z: number; top: number }, bare = bareFrom(cell)): THREE.BufferGeometry {
  const random = seededRandom(cell.i * 131 + cell.j * 17 + 5000)
  const own = noise2(cell.i * 3.7 + 1, cell.j * 4.3)
  const slope: [number, number] = [(own - 0.5) * 0.16, (noise2(cell.j * 2.9, cell.i * 5.1) - 0.5) * 0.16]
  const levels = rings(cell.top, jointsOf(cell.top, bare, random), random).map((ring) => corners(ring, cell.top, leanAt(cell.x, cell.z), slope))
  const at: number[] = []
  const face = (...points: Vec3[]) => points.forEach((p) => at.push(...p))
  for (let n = 0; n + 1 < levels.length; n++) {
    const [low, high] = [levels[n], levels[n + 1]]
    for (let k = 0; k < 6; k++) {
      const next = (k + 1) % 6
      face(low[k], high[k], high[next])
      face(low[k], high[next], low[next])
    }
  }
  const last = levels[levels.length - 1]
  for (let k = 1; k < 5; k++) face(last[0], last[k + 1], last[k])
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(at, 3))
  g.computeVertexNormals()
  g.userData.look = 'plain'
  return g
}

/** A drum that has fallen: a short length of column with both ends broken, to lie at the foot */
export function drum(long: number, wide: number, seed: number): THREE.BufferGeometry {
  const random = seededRandom(seed * 7 + 3)
  const ends = [-1, 1].map((end) => Array.from({ length: 6 }, (_, k): Vec3 => [Math.cos((k / 6) * Math.PI * 2) * wide, end * (long / 2) * (0.8 + random() * 0.25), Math.sin((k / 6) * Math.PI * 2) * wide]))
  const at: number[] = []
  const face = (...points: Vec3[]) => points.forEach((p) => at.push(...p))
  for (let k = 0; k < 6; k++) {
    const next = (k + 1) % 6
    face(ends[0][k], ends[1][k], ends[1][next])
    face(ends[0][k], ends[1][next], ends[0][next])
  }
  for (let k = 1; k < 5; k++) {
    face(ends[1][0], ends[1][k + 1], ends[1][k])
    face(ends[0][0], ends[0][k], ends[0][k + 1])
  }
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(at, 3))
  g.computeVertexNormals()
  g.userData.look = 'plain'
  return g
}

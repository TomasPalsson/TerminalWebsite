import * as THREE from 'three'
import type { Part } from '../../room/geometry'
import { seededRandom } from '../../random'
import { groundAt, noise2 } from '../terrain'
import { CAP, DECKS, LEDGE, LIP, capped, cragAt, faceLine, inHollow, inOpen, rimLine, type Spot } from './fossLayout'
import { put } from './lighthouseGeometry'
import { glowing } from './stoneSurface'

/**
 * The basalt of the waterfall: slim six-sided columns on one honeycomb. Round the horseshoe they stand from the
 * snow up into the cap rock. Under the cap, where the fall has undermined them, they have broken off and hang
 * from the roof like organ pipes, short at the edge and longer towards the wall; what is left of them below is
 * the ledge one walks on behind the water. Down the spurs there is no cap, and their heads step down to the beach.
 */

export const BASALT = ['#4a4d55', '#565a62', '#40434a', '#5c5d60', '#4e5158', '#3c3f46']
/** How far apart the columns stand, and how thick each is: thick enough to leave no gap between neighbours */
export const APART = 0.46
const THICK = APART * 0.6
/** Heads of columns that show stand on steps this high */
const STEP = 0.25
/** How much room there is over the ledge, under the lowest of the hanging columns */
export const HEADROOM = 2.5

type Vec3 = [number, number, number]
/** One length of column in the world's heights: from `top` down to `end`, with a worn head if that shows and a broken end if that hangs free */
export type Length = { top: number; end: number; wide: number; seed: number; head?: boolean; broken?: boolean }

/** The six corners of a level: turned, set a little off the middle, each `drop[k]` lower */
function level(y: number, r: number, turn: number, off: [number, number], drop?: number[]): Vec3[] {
  return Array.from({ length: 6 }, (_, k): Vec3 => [Math.cos((k / 6) * Math.PI * 2 + turn) * r + off[0], y - (drop ? drop[k] : 0), Math.sin((k / 6) * Math.PI * 2 + turn) * r + off[1]])
}

/**
 * One column about its own middle line. It cracked across every metre or so as it cooled, and each length sits a
 * little off the one above; where it has broken off, the end is a slanting, splintered face.
 */
export function prism({ top, end, wide, seed, head = false, broken = false }: Length): THREE.BufferGeometry {
  const random = seededRandom(seed * 131 + 7)
  const turn = random() * 1.05
  const at: number[] = []
  const face = (...points: Vec3[]) => points.forEach((p) => at.push(...p))
  let high = level(top - (head ? WORN : 0), wide * (head ? 0.9 : 1), turn, [0, 0])
  // A head is worn round: its edge lies a little lower than its middle
  if (head) for (let k = 0; k < 6; k++) face([0, top, 0], high[(k + 1) % 6], high[k])
  for (let y = top; y > end + 1e-3; ) {
    const next = Math.max(end, y - (1.4 + random() * 2.2))
    const last = next - end < 0.35
    const r = wide * (0.95 + random() * 0.09)
    const off: [number, number] = [(random() - 0.5) * 0.03, (random() - 0.5) * 0.03]
    if (y < top || head) high = level(y - (y === top && head ? WORN : 0), r, turn, off)
    const slant = last && broken ? Array.from({ length: 6 }, (_, k) => wide * (0.9 * Math.abs(Math.sin(k + seed)) + 0.5 * random())) : undefined
    const low = level(last ? end : next, r, turn, off, slant)
    for (let k = 0; k < 6; k++) {
      const n = (k + 1) % 6
      face(low[k], high[k], high[n])
      face(low[k], high[n], low[n])
    }
    // A broken end comes to a blunt point where the last of it snapped
    const tip: Vec3 = [off[0], end - wide * (0.2 + 0.4 * random()), off[1]]
    if (last && broken) for (let k = 0; k < 6; k++) face(tip, low[k], low[(k + 1) % 6])
    y = last ? end : next
  }
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(at, 3))
  g.userData.look = 'plain'
  return soften(g)
}

/** How much lower the edge of a worn head lies than its middle, metres */
const WORN = 0.05

/**
 * Light falls on the sides of a column (one stood up on its own middle line) as on worn stone, not on a box: each
 * corner of a face is lit partly as the next face round is, so the edges read rounded and the six sides still show.
 */
export function soften(g: THREE.BufferGeometry, round = 0.8): THREE.BufferGeometry {
  g.computeVertexNormals()
  const { position: p, normal: n } = g.attributes
  const out = new THREE.Vector3()
  for (let i = 0; i < p.count; i++) {
    const [nx, ny, nz] = [n.getX(i), n.getY(i), n.getZ(i)]
    const across = Math.hypot(p.getX(i), p.getZ(i))
    if (Math.abs(ny) > 0.6 || across < 1e-4) continue
    out.set(nx + (round * p.getX(i)) / across, ny, nz + (round * p.getZ(i)) / across).normalize()
    n.setXYZ(i, out.x, out.y, out.z)
  }
  return g
}

const [RIM, FACE] = [rimLine(90), faceLine(90)]
const nearest = (line: Spot[], x: number, z: number) => Math.min(...line.map(([lx, lz]) => Math.hypot(x - lx, z - lz)))

/** How far under the cap a spot is: 0 at its edge, 1 at the wall */
export const under = (x: number, z: number) => nearest(RIM, x, z) / (nearest(RIM, x, z) + nearest(FACE, x, z) + 1e-6)
/** Whether a spot is over the ledge, or over the steps in front of it */
export const overLedge = (x: number, z: number, front = 0) => Math.abs(x - LEDGE.x) < LEDGE.half && z > LEDGE.from - front && z < LEDGE.to + 0.4
/** The underside of the cap rock over a spot */
export const roofAt = (x: number, z: number) => cragAt(x, z) - CAP * capped(z)

/** Every cell of the honeycomb round the horseshoe: [x, z, its number] */
function cells(): [number, number, number][] {
  const out: [number, number, number][] = []
  const rows = Math.ceil(13 / (APART * 0.866))
  for (let j = 0; j < rows; j++) {
    for (let i = 0; i < Math.ceil(16 / APART); i++) out.push([LIP.x - 8 + (i + (j & 1) * 0.5) * APART, LIP.z - 6.5 + j * APART * 0.866, j * 97 + i])
  }
  return out
}

/** What hangs from the roof in a cell under the cap: short at the edge, longer towards the wall, and no two alike */
function hung(x: number, z: number, n: number, random: () => number): Length {
  const [deep, roof, ground] = [under(x, z), roofAt(x, z), groundAt(x, z)]
  const floor = overLedge(x, z) ? LEDGE.y + HEADROOM : ground - 0.3
  const long = Math.min(roof - floor, (0.3 + (roof - floor) * deep ** 1.4) * (0.5 + 0.7 * random()) + (random() < 0.12 ? 0.9 : 0))
  const whole = !overLedge(x, z) && deep > 0.8
  return { top: roof + 0.08, end: whole ? ground - 0.3 : roof - long, wide: THICK, seed: n, broken: !whole }
}

/** The head of the ledge in a cell, or of the steps before it and at its ends: what is left of a column that broke off */
function stump(x: number, z: number, n: number, random: () => number): Length {
  const end = DECKS.find((deck, k) => k > 0 && Math.abs(x - deck.x) < deck.w / 2)
  // In front of the ledge the stumps go down in steps, each lower than the one behind
  const down = z < LEDGE.from ? 0.3 + Math.floor((LEDGE.from - z) / 0.42) * 0.55 + random() * 0.25 : random() * 0.05
  return { top: (end ? end.top : LEDGE.y) - down, end: groundAt(x, z) - 0.25, wide: THICK * 1.04, seed: n + 5000, head: true }
}

/** What stands in a cell of the wall: a whole column, into the cap where there is one, else with its head in the open on its own step */
function standing(x: number, z: number, n: number): Length {
  const bare = capped(z) < 0.5
  const head = Math.round((cragAt(x, z) + (noise2(n * 3.7, 2) - 0.4) * 0.4) / STEP) * STEP
  return { top: bare ? head : roofAt(x, z) + 0.3, end: groundAt(x, z) - 0.3, wide: THICK, seed: n, head: bare }
}

/** Whether a cell that is not in the horseshoe stands at its edge: such a one is seen, those behind it are not */
function edging(x: number, z: number, reach: number): boolean {
  for (let k = 0; k < 6; k++) if (inHollow(x + Math.cos(k * 1.047) * reach, z + Math.sin(k * 1.047) * reach)) return true
  return false
}

/** The columns as parts: `wall` is what is seen from afar, `stumps` the heads of the ledge and its steps */
export function columnParts(): { wall: Part[]; stumps: Part[] } {
  const random = seededRandom(51)
  const [wall, stumps]: Part[][] = [[], []]
  const add = (to: Part[], x: number, z: number, length: Length) => {
    if (length.top - length.end > 0.12) to.push(put(prism(length), BASALT[Math.abs(length.seed * 7) % BASALT.length], [x, 0, z]))
  }
  for (const [x, z, n] of cells()) {
    if (cragAt(x, z) < groundAt(x, z) + 0.3) continue
    if (!inHollow(x, z)) {
      if (edging(x, z, APART * 1.2)) add(wall, x, z, standing(x, z, n))
      continue
    }
    if (overLedge(x, z, 1.2)) add(stumps, x, z, stump(x, z, n, random))
    if (!inOpen(x, z)) add(wall, x, z, capped(z) > 0.5 ? hung(x, z, n, random) : standing(x, z, n))
  }
  // Under the cap no moon reaches: what light there is comes back off the snow and the water
  return { wall: glowing(0.55, wall), stumps }
}

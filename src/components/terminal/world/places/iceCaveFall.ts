import * as THREE from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { seededRandom } from '../../random'
import { groundAt } from '../terrain'
import { APEX, CZ, DROPS, DROP_TIP, FALL, FLOOR, HALF, MOUTH, apse, vaultHeight } from './iceCaveLayout'

/**
 * The frozen waterfall, its icicles and the cave's: columns and curtains of ice of every width, fused where they met,
 * swollen into lumps at the foot where the spray froze, with a thread still running.
 * `aKind` says what a corner is: 0 the fall's milky ice, 1 running water, 2 a clear icicle.
 */

export const CREVICE = FALL.z + 0.4
const X_PLANE = MOUTH - 0.12
const NZ = 64
const NY = 76

type Arrays = { pos: number[]; thick: number[]; kind: number[]; seed: number[]; idx: number[] }
const empty = (): Arrays => ({ pos: [], thick: [], kind: [], seed: [], idx: [] })

const smooth = (lo: number, hi: number, v: number) => {
  const t = Math.min(1, Math.max(0, (v - lo) / (hi - lo)))
  return t * t * (3 - 2 * t)
}
const gauss = (v: number) => Math.exp(-v * v)
/** Smooth value noise on a plane */
function vn(x: number, y: number): number {
  const [i, j] = [Math.floor(x), Math.floor(y)]
  const h = (a: number, b: number) => {
    const s = Math.sin(a * 127.1 + b * 311.7) * 43758.5453
    return s - Math.floor(s)
  }
  const [u, v] = [smooth(0, 1, x - i), smooth(0, 1, y - j)]
  return (h(i, j) * (1 - u) + h(i + 1, j) * u) * (1 - v) + (h(i, j + 1) * (1 - u) + h(i + 1, j + 1) * u) * v
}

/** One column of the fall: where it stands across it, half its width, how proud it stands, and how far up it begins (not all reach the lip) */
type Column = { z: number; w: number; proud: number; top: number; lean: number }
const COLUMNS: Column[] = (() => {
  const random = seededRandom(77)
  const out: Column[] = []
  let edge = -FALL.half + 0.1
  while (edge < FALL.half - 0.3) {
    const w = 0.16 + 0.5 * random() ** 1.5
    // Some stand clear of the one before, some froze into it
    const z = edge + w * (0.55 + 0.75 * random())
    out.push({ z, w, proud: 0.5 + 0.5 * random(), top: random() < 0.3 ? 0.5 + 0.35 * random() : 2, lean: (random() - 0.5) * 0.3 })
    edge = z + w
  }
  return out
})()

/** Round lumps packed side by side, as spray freezes: 0 between them, 1 on top of one */
function lumps(u: number, v: number): number {
  const [i, j] = [Math.floor(u), Math.floor(v)]
  let best = 0
  for (let a = -1; a <= 1; a++) {
    for (let b = -1; b <= 1; b++) {
      const r = 0.45 + 0.4 * vn(i + a + 0.5, j + b + 9.5)
      const d = Math.hypot(i + a + vn(i + a + 3.5, j + b + 0.5) - u, j + b + vn(i + a + 0.5, j + b + 6.5) - v) / r
      best = Math.max(best, 1 - d * d)
    }
  }
  return best
}

/** How proud the columns stand at a place, 0 in the gap between two and 1 on the crest of a thick one */
export function fallRelief(dz: number, y: number, t: number): number {
  let sum = 0
  COLUMNS.forEach((c, i) => {
    // A column wanders a little on its way down and spreads towards its foot
    const mid = c.z + c.lean * (1 - t) + (vn(y * 0.6, i * 3.7) - 0.5) * 0.16
    const r = Math.abs(dz - mid) / (c.w * (1 + 0.3 * (1 - t) ** 2) * (0.85 + 0.3 * vn(y * 1.3, i * 5.1)))
    if (r < 1) sum += (Math.sqrt(1 - r * r) * c.proud * smooth(c.top, c.top - 0.14, t)) ** 4
  })
  return Math.min(1, sum ** 0.25)
}

/** How far the ice stands out from the rock at height fraction t (0 foot, 1 lip) and sideways offset dz, in metres */
export function fallDepth(dz: number, y: number, t: number): number {
  // Ledges of the rock behind, where the water piled up: each stronger in some places than others
  const ledge = (at: number, wide: number, k: number) => gauss((t - at - (vn(dz * 0.8, k) - 0.5) * 0.07) / wide) * (0.4 + 1.2 * vn(dz * 0.7 + 3, k))
  const foot = smooth(0.3, 0.02, t)
  const env = 0.2 + 0.7 * (1 - t) ** 1.7 + 0.34 * ledge(0.62, 0.07, 1.5) + 0.28 * ledge(0.37, 0.06, 4.5) + 0.3 * gauss(t / 0.08)
  const swell = 1 + 0.3 * (vn(dz * 2.3, y * 1.5) - 0.5)
  const wobble = (vn(y * 1.1, dz > 0 ? 7.3 : 2.1) - 0.5) * 1.6 + (vn(y * 4.1, dz > 0 ? 1.7 : 9.4) - 0.5) * 0.4
  const edge = smooth(0, 0.7, FALL.half * (0.78 + 0.22 * (1 - t)) - Math.abs(dz) + wobble)
  const crevice = 1 - Math.exp(-(((dz - (CREVICE - FALL.z)) / 0.16) ** 2))
  const body = env * (0.22 + 0.78 * fallRelief(dz, y, t)) * swell + 0.3 * foot * lumps(dz * 2.4, y * 2.4)
  return Math.max(0, body * edge * crevice)
}

function curtain(a: Arrays) {
  for (let j = 0; j <= NY; j++) {
    for (let i = 0; i <= NZ; i++) {
      const dz = (i / NZ - 0.5) * 2 * FALL.half
      const z = FALL.z + dz
      const g = groundAt(MOUTH, z) - 0.35
      const t = j / NY
      const y = g + (FALL.top - g) * t
      const d = fallDepth(dz, y, t)
      // Over the lip the ice rolls back onto the rock
      const roll = smooth(0.93, 1, t)
      a.pos.push(X_PLANE - d + roll * 0.55, y + roll * 0.05, z)
      a.thick.push(Math.min(1, d / 0.85))
      a.kind.push(0)
      a.seed.push(fallRelief(dz, y, t))
    }
  }
  for (let j = 0; j < NY; j++) {
    for (let i = 0; i < NZ; i++) {
      const k = j * (NZ + 1) + i
      a.idx.push(k, k + 1, k + NZ + 1, k + 1, k + NZ + 2, k + NZ + 1)
    }
  }
}

/** A cone of clear ice from (x, y, z) hanging `len` down, a little crooked */
function icicle(a: Arrays, [x, y, z]: [number, number, number], len: number, r0: number, thick: number, bend: number, seed: number) {
  const base = a.pos.length / 3
  const ts = [0, 0.4, 0.76]
  const sides = 6
  ts.forEach((t) => {
    const r = r0 * (1 - t) ** 0.8 * (1 + 0.18 * Math.sin(t * 9 + seed * 20))
    for (let s = 0; s < sides; s++) {
      const th = (s / sides) * Math.PI * 2 + seed * 7
      a.pos.push(x + Math.cos(th) * r + bend * t * t, y - len * t, z + Math.sin(th) * r)
      a.thick.push(thick * (1 - 0.75 * t))
      a.kind.push(2)
      a.seed.push(seed)
    }
  })
  a.pos.push(x + bend, y - len, z)
  a.thick.push(0.04)
  a.kind.push(2)
  a.seed.push(seed)
  for (let l = 0; l < ts.length - 1; l++) {
    for (let s = 0; s < sides; s++) {
      const [p, q, r, u] = [base + l * sides + s, base + l * sides + ((s + 1) % sides), base + (l + 1) * sides + s, base + (l + 1) * sides + ((s + 1) % sides)]
      a.idx.push(p, q, r, q, u, r)
    }
  }
  const tipRing = base + (ts.length - 1) * sides
  for (let s = 0; s < sides; s++) a.idx.push(tipRing + s, tipRing + ((s + 1) % sides), base + ts.length * sides)
}

/** A few clear icicles where the fall overhangs: under its lip and under the two ledges */
function fallIcicles(a: Arrays) {
  const random = seededRandom(404)
  const ledges: [number, number, number][] = [[0.955, 26, 1.5], [0.6, 16, 1.1], [0.35, 10, 0.8]]
  for (const [t, count, longest] of ledges) {
    for (let n = 0; n < count; n++) {
      const dz = (random() - 0.5) * 2 * (FALL.half - 0.2)
      const z = FALL.z + dz
      const g = groundAt(MOUTH, z) - 0.35
      const y = g + (FALL.top - g) * t + (random() - 0.5) * 0.2
      const d = fallDepth(dz, y, t)
      // Water drips from what stands proud: nothing hangs in the gaps
      if (d < 0.25) continue
      const len = 0.2 + (longest - 0.2) * random() ** 2
      icicle(a, [X_PLANE - d * 0.9, y - 0.04, z], len, 0.03 + len * 0.05 + random() * 0.03, 0.55 + 0.4 * random(), (random() - 0.5) * 0.08, random())
    }
  }
}

/** Where the cave's ceiling is at (x, z) */
export function ceilingY(x: number, z: number): number {
  const k = apse(x)
  const zp = (z - CZ) / Math.max(k, 0.05)
  return FLOOR + 0.03 + vaultHeight(zp) * k
}

function caveIcicles(a: Arrays) {
  const random = seededRandom(515)
  for (const d of DROPS) {
    const y = ceilingY(d.x, d.z) - 0.02
    icicle(a, [d.x, y, d.z], Math.max(0.25, y - DROP_TIP), 0.045, 0.7, 0, random())
  }
  for (let n = 0; n < 110; n++) {
    const x = 72.4 + random() * 8
    const zp = (random() - 0.5) * 2 * 1.55 * apse(x)
    const y = ceilingY(x, CZ + zp) - 0.04
    const edge = Math.abs(zp) / 1.6
    icicle(a, [x, y, CZ + zp], (0.1 + 0.8 * random() ** 2.4) * (1 - edge * 0.4), 0.02 + random() * 0.045, 0.6, (random() - 0.5) * 0.05, random())
  }
}

/** A fringe of icicles along the lip of the mouth, longest over the middle, where the drip from the roof is */
function mouthIcicles(a: Arrays) {
  const random = seededRandom(626)
  for (let n = 0; n < 34; n++) {
    const th = Math.PI * (0.2 + 0.6 * random())
    const [c, s] = [Math.cos(th), Math.sin(th)]
    const y = FLOOR + (APEX + 0.02) * s ** 0.77
    const z = CZ - (HALF + 0.02) * Math.sign(c) * Math.abs(c) ** 0.77
    const len = (0.12 + 0.75 * random() ** 2.2) * (0.35 + 0.65 * s ** 4)
    icicle(a, [MOUTH - 0.22 + random() * 0.3, y, z], len, 0.02 + len * 0.05 + random() * 0.015, 0.65, (random() - 0.5) * 0.04, random())
  }
}

/** The thread of water still running, behind the fused rope at the crevice */
function thread(a: Arrays) {
  const base = a.pos.length / 3
  const steps = 40
  for (let i = 0; i <= steps; i++) {
    const g = groundAt(MOUTH, CREVICE) - 0.2
    const y = g + ((FALL.top - g) * i) / steps
    const wob = Math.sin(i * 0.9) * 0.012
    for (const side of [-1, 1]) {
      a.pos.push(X_PLANE + 0.03, y, CREVICE + wob + side * 0.07)
      a.thick.push(0.5)
      a.kind.push(1)
      a.seed.push(i / steps)
    }
  }
  for (let i = 0; i < steps; i++) a.idx.push(base + i * 2, base + i * 2 + 1, base + i * 2 + 2, base + i * 2 + 1, base + i * 2 + 3, base + i * 2 + 2)
}

function toGeometry(a: Arrays): THREE.BufferGeometry {
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(a.pos, 3))
  g.setAttribute('aThick', new THREE.Float32BufferAttribute(a.thick, 1))
  g.setAttribute('aKind', new THREE.Float32BufferAttribute(a.kind, 1))
  g.setAttribute('aSeed', new THREE.Float32BufferAttribute(a.seed, 1))
  g.setIndex(a.idx)
  g.computeVertexNormals()
  return g
}

/** Curtain, icicles and thread as one skin */
export function iceGeometry(): THREE.BufferGeometry {
  const parts = [curtain, fallIcicles, caveIcicles, mouthIcicles, thread].map((build) => {
    const a = empty()
    build(a)
    return toGeometry(a)
  })
  return mergeGeometries(parts)
}

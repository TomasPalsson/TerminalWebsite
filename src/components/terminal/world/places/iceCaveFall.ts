import * as THREE from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { seededRandom } from '../../random'
import { groundAt } from '../terrain'
import { APEX, CZ, DROPS, DROP_TIP, FALL, FLOOR, HALF, MOUTH, apse, vaultHeight } from './iceCaveLayout'

/** The frozen waterfall, its icicles and the cave's: fused ropes of ice, thicker towards the foot, with a thread still running */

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

/** How far the ice stands out from the rock at height fraction t (0 foot, 1 lip) and sideways offset dz, in metres */
export function fallDepth(dz: number, y: number, t: number): number {
  const env = 0.2 + 0.7 * (1 - t) ** 1.7 + 0.34 * gauss((t - 0.62) / 0.07) + 0.28 * gauss((t - 0.37) / 0.06) + 0.35 * gauss(t / 0.08)
  const rope = (0.5 + 0.5 * Math.cos((dz * 3.4 + 1.1 * vn(dz * 1.4, y * 0.35)) * Math.PI * 2)) ** 0.8
  const rope2 = 0.5 + 0.5 * Math.cos((dz * 8.3 + 2 * vn(dz * 3, y * 0.5 + 4)) * Math.PI * 2)
  const wobble = (vn(y * 1.1, dz > 0 ? 7.3 : 2.1) - 0.5) * 1.6 + (vn(y * 4.1, dz > 0 ? 1.7 : 9.4) - 0.5) * 0.4
  const edge = smooth(0, 0.7, FALL.half * (0.78 + 0.22 * (1 - t)) - Math.abs(dz) + wobble)
  const crevice = 1 - Math.exp(-(((dz - (CREVICE - FALL.z)) / 0.16) ** 2))
  return Math.max(0, env * (0.2 + 0.65 * rope + 0.15 * rope2) * edge * crevice)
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
      a.seed.push(vn(z * 2, y))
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
      a.kind.push(0)
      a.seed.push(seed)
    }
  })
  a.pos.push(x + bend, y - len, z)
  a.thick.push(0.04)
  a.kind.push(0)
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

/** Icicles hanging from ledges of the fall, and small ones all over its face */
function fallIcicles(a: Arrays) {
  const random = seededRandom(404)
  const ledges: [number, number, number][] = [[0.965, 60, 2.1], [0.62, 50, 1.6], [0.37, 42, 1.2], [0.1, 30, 0.8]]
  for (const [t, count, longest] of ledges) {
    for (let n = 0; n < count; n++) {
      const dz = (random() - 0.5) * 2 * (FALL.half - 0.2)
      const z = FALL.z + dz
      const g = groundAt(MOUTH, z) - 0.35
      const y = g + (FALL.top - g) * t + (random() - 0.5) * 0.3
      const d = fallDepth(dz, y, t)
      if (d < 0.1) continue
      const len = 0.25 + (longest - 0.25) * random() ** 2
      icicle(a, [X_PLANE - d * 0.92, y - 0.04, z], len, 0.035 + random() * 0.07, 0.55 + 0.4 * random(), (random() - 0.5) * 0.12, random())
    }
  }
  for (let n = 0; n < 40; n++) {
    const dz = (random() - 0.5) * 2 * (FALL.half - 0.4)
    const t = 0.15 + 0.8 * random()
    const g = groundAt(MOUTH, FALL.z + dz) - 0.35
    const y = g + (FALL.top - g) * t
    const d = fallDepth(dz, y, t)
    if (d > 0.1) icicle(a, [X_PLANE - d * 0.95, y, FALL.z + dz], 0.15 + random() * 0.5, 0.03 + random() * 0.04, 0.4 + 0.5 * random(), 0, random())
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

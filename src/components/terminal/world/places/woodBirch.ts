import * as THREE from 'three'
import { seededRandom } from '../../random'
import { MeshBuilder, lerp, mixRgb, rgb, smooth, sweep, type V3 } from './woodMesh'
import { mound, type Detail } from './woodSpray'

/** Birches are modelled this tall; the instances stretch them to 3..6 m */
export const BIRCH_H = 5

export type BirchShape = { limbs: number; twin: boolean; droop: number; lean: number; twigs: number }

export const BIRCH_SHAPES: BirchShape[] = [
  { limbs: 9, twin: false, droop: 0.55, lean: 0.15, twigs: 4 },
  { limbs: 7, twin: true, droop: 0.75, lean: 0.45, twigs: 4 },
  { limbs: 11, twin: false, droop: 0.4, lean: 0.05, twigs: 3 },
]

const PALE = rgb('#d9d5cb')
const GREY = rgb('#4a443d')
const TWIG = rgb('#3a2a28')
const FROST = rgb('#dbe8f7')
const MARK = rgb('#15120f')
const YOUNG = rgb('#8f6f5c')
const STOCK = rgb('#b6b0a6')

const radiusAt = (y: number) => 0.062 * (1 - y / (BIRCH_H + 0.4)) ** 0.9 * (y < 0.35 ? 1.4 - y : 1) + 0.01

function trunkPoint(shape: BirchShape, y: number, phase: number): V3 {
  const bend = shape.lean * (Math.max(0, y) / BIRCH_H) ** 1.6
  return [bend + 0.05 * Math.sin(y * 1.7 + phase), y, 0.04 * Math.sin(y * 2.3 + phase * 2)]
}

function barkTone(y: number, mottle: number): V3 {
  const dirty = 1 - smooth(0.5, 1.3, y)
  const young = smooth(3.7, 4.9, y)
  const base = mixRgb(mixRgb(PALE, GREY, dirty), YOUNG, young)
  return mixRgb(base, GREY, mottle * 0.28)
}

/**
 * From far off a birch is made of less: a trunk of fewer rings and sides, limbs of fewer bends, and of its twigs, which
 * are thinner than a pixel there, fewer and thicker ones that weigh the same in the picture. The dice are thrown as
 * for the full tree, so every limb is where it is on that.
 */
const RINGS = [13, 7, 4, 3]
const SIDES = [7, 5, 3, 3]
const BENDS = [4, 3, 2, 2]
const THICKER = [1, 1.7, 2.6, 3.6]
type Lighter = { detail: Detail; spare: MeshBuilder }

function trunk(b: MeshBuilder, shape: BirchShape, random: () => number, phase: number, { detail, spare }: Lighter) {
  const ys = Array.from({ length: RINGS[detail] }, (_, i) => (i / (RINGS[detail] - 1)) * BIRCH_H - 0.15)
  const mottle = Array.from({ length: 13 * 8 }, () => random())
  sweep(b, ys.map((y) => trunkPoint(shape, y, phase)), ys.map(radiusAt), SIDES[detail], (i, k) => barkTone(ys[i], mottle[(i * 8 + k) % mottle.length]))
  // The dark lenticels and scars every birch wears
  const marks = detail ? spare : b
  for (let n = 0; n < 26; n++) {
    const y = lerp(0.45, 4.1, random())
    const angle = random() * Math.PI * 2
    const [c, r] = [trunkPoint(shape, y, phase), radiusAt(y) + 0.004]
    const [da, h] = [lerp(0.35, 1.0, random()) * (0.06 / radiusAt(y)) * 0.5, lerp(0.012, 0.035, random())]
    const at = (a: number, dy: number) => marks.vert([c[0] + Math.cos(a) * r, y + dy, c[2] + Math.sin(a) * r], MARK)
    marks.quad(at(angle - da, 0), at(angle, h), at(angle + da, 0), at(angle, -h * 0.8))
  }
}

const frost = (ring: number, k: number, rings: number, warm: V3): V3 => (k === 0 ? mixRgb(FROST, warm, smooth(0.55, 1, ring / rings) * 0.4) : mixRgb(warm, TWIG, ring / rings))

/** A branch or twig through points, bare and rimmed with frost along the top */
function stick(b: MeshBuilder, pts: V3[], r0: number, r1: number, warm: V3) {
  const n = pts.length
  sweep(b, pts, pts.map((_, i) => lerp(r0, r1, i / (n - 1))), 3, (i, k) => frost(i, k, n - 1, warm))
}

function along(p: THREE.Vector3, dir: THREE.Vector3, len: number, n: number, droop: number): V3[] {
  return Array.from({ length: n }, (_, k) => {
    const t = k / (n - 1)
    return [p.x + dir.x * len * t, p.y + dir.y * len * t - droop * len * t * t, p.z + dir.z * len * t]
  })
}

/** Twigs hang from the limb, and thinner ones from them */
function twigs(b: MeshBuilder, shape: BirchShape, limb: V3[], dir: THREE.Vector3, random: () => number, { detail }: Lighter) {
  const axis = new THREE.Vector3()
  const thick = THICKER[detail]
  for (let n = 0; n < shape.twigs; n++) {
    const t = n === shape.twigs - 1 ? 1 : lerp(0.25, 0.85, (n + random() * 0.5) / shape.twigs)
    const p = new THREE.Vector3(...limb[Math.min(limb.length - 1, Math.round(t * (limb.length - 1)))])
    axis.set(random() - 0.5, 0.2, random() - 0.5).normalize()
    const d = dir.clone().applyAxisAngle(axis, lerp(0.45, 0.95, random()))
    const length = lerp(0.45, 0.85, random())
    const pts = along(p, d, length, 3, shape.droop * 0.6)
    if (!detail) stick(b, pts, 0.0085, 0.0035, TWIG)
    let tip = pts[2]
    for (let m = 0; m < 2; m++) {
      const q = new THREE.Vector3(...pts[m + 1])
      const fine = d.clone().applyAxisAngle(new THREE.Vector3(random() - 0.5, 0.5, random() - 0.5).normalize(), lerp(0.4, 1.0, random())).add(new THREE.Vector3(0, -0.9, 0)).normalize()
      const hanging = along(q, fine, lerp(0.28, 0.5, random()), 2, 0.2)
      if (!detail) stick(b, hanging, 0.0055, 0.0025, TWIG)
      tip = hanging[1]
    }
    // From far off: one stroke from the limb to where the twig's last hanging end is, so the crown is as wide as it was
    if (detail === 1) stick(b, [pts[0], pts[2], tip], 0.0085 * thick, 0.003 * thick, TWIG)
    if (detail === 2 && n % 2 === 1) stick(b, [pts[0], tip], 0.0085 * thick, 0.003 * thick, TWIG)
    if (detail === 3 && n % 4 === 1) stick(b, [pts[0], tip], 0.0085 * thick, 0.003 * thick, TWIG)
  }
}

function limbs(b: MeshBuilder, shape: BirchShape, random: () => number, phase: number, lighter: Lighter) {
  for (let i = 0; i < shape.limbs; i++) {
    const y = lerp(1.3, 4.35, (i + random() * 0.6) / shape.limbs)
    const azimuth = i * 2.399 + random() * 0.5
    const elevation = lerp(0.65, 1.0, random()) * lerp(0.95, 0.7, y / BIRCH_H)
    const dir = new THREE.Vector3(Math.cos(azimuth) * Math.cos(elevation), Math.sin(elevation), Math.sin(azimuth) * Math.cos(elevation))
    const length = lerp(1.5, 0.75, y / BIRCH_H) * lerp(0.85, 1.15, random())
    const [tx, , tz] = trunkPoint(shape, y, phase)
    const limb = along(new THREE.Vector3(tx, y, tz), dir, length, 4, shape.droop * 0.35)
    stick(b, lighter.detail ? along(new THREE.Vector3(tx, y, tz), dir, length, BENDS[lighter.detail], shape.droop * 0.35) : limb, 0.02, 0.007, STOCK)
    twigs(b, shape, limb, dir, random, lighter)
    if (i % 3 === 0 && !lighter.detail) mound(b, [tx + dir.x * 0.18, y + dir.y * 0.18 + 0.02, tz + dir.z * 0.18], 0.07, 0.05, 0.25, i)
  }
}

/** A birch, or with `detail` the same birch in fewer triangles for the middle distance (1) and for far off (2) */
export function birchGeometry(shape: BirchShape, seed: number, detail: Detail = 0): THREE.BufferGeometry {
  const random = seededRandom(seed)
  const b = new MeshBuilder()
  const lighter: Lighter = { detail, spare: new MeshBuilder() }
  const phase = random() * 6
  trunk(b, shape, random, phase, lighter)
  limbs(b, shape, random, phase, lighter)
  if (shape.twin) {
    // A second stem leaving the first low down
    const [x, , z] = trunkPoint(shape, 1.2, phase)
    const stem = along(new THREE.Vector3(x, 1.2, z), new THREE.Vector3(0.45, 0.85, 0.1).normalize(), 3.2, 6, 0.1)
    stick(b, detail ? [stem[0], stem[2], stem[5]] : stem, 0.036, 0.01, STOCK)
    twigs(b, { ...shape, twigs: 5 }, stem.slice(2), new THREE.Vector3(0.35, 0.9, 0.1).normalize(), random, lighter)
  }
  return b.build()
}

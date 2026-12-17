import * as THREE from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { seededRandom } from '../../random'
import { FACE_UP, JOINTS, TORSO, onHead, type V3 } from './horsesSdf'
import { crestAt, neckT } from './horsesShape'

/** What kind of hair a ribbon is, as the shader knows it */
export const MANE = 0
export const TAIL = 1
export const FORELOCK = 2
export const FEATHER = 3

type Strand = { kind: number; horse: number; root: V3; path: V3[]; width: number; leg: number; random: number }

const lerp = THREE.MathUtils.lerp

/** Half the width of the body at a height and station: where the skin is, going out from the middle line */
function halfWidthAt(y: number, z: number): number {
  let [lo, hi] = [0, 0.45]
  for (let i = 0; i < 12; i++) {
    const mid = (lo + hi) / 2
    if (TORSO(mid, y, z) < 0) lo = mid
    else hi = mid
  }
  return lo
}

/** Mane: from the poll to the withers, mostly over the right side, falling along the neck and tousled */
function maneStrands(horse: number, random: () => number, count: number): Strand[] {
  return Array.from({ length: count }, () => {
    const z = lerp(0.26, 0.98, Math.pow(random(), 0.85))
    const root: V3 = [(random() - 0.5) * 0.05, crestAt(z) - 0.015, z]
    const length = (0.3 + random() * 0.32) * (0.8 + 0.4 * Math.sin(((z - 0.26) / 0.72) * 3))
    const side = random() < 0.7 ? 1 : -1
    const flare = random() * 0.09
    const wild = (random() - 0.5) * 0.06
    const path = Array.from({ length: 6 }, (_, i): V3 => {
      const s = i / 5
      const y = root[1] - length * s
      const zz = z - 0.06 * s * (0.2 + random() * 0.6) + wild * s
      return [side * (halfWidthAt(y, zz) + 0.014 + flare * s * s) + (random() - 0.5) * 0.01 * s, y, zz]
    })
    return { kind: MANE, horse, root, path, width: 0.07 + random() * 0.05, leg: -1, random: random() }
  })
}

/** Where the rump ends at a height, on the middle line */
function rumpAt(y: number): number {
  let [inside, outside] = [-0.4, -1.1]
  for (let i = 0; i < 20; i++) {
    const mid = (inside + outside) / 2
    if (TORSO(0, y, mid) < 0) inside = mid
    else outside = mid
  }
  return inside
}

/** Tail: from the dock, out and then down to well below the hocks, fanning as it falls */
function tailStrands(horse: number, random: () => number, count: number): Strand[] {
  return Array.from({ length: count }, () => {
    const y = 1.1 + random() * 0.16
    const root: V3 = [(random() - 0.5) * 0.12, y, rumpAt(y) + 0.03]
    const length = 0.7 + random() * 0.38
    const spread = (random() - 0.5) * 0.3
    const bow = (random() - 0.5) * 0.08
    const path = Array.from({ length: 8 }, (_, i): V3 => {
      const s = i / 7
      const out = Math.sin(Math.min(1, s * 2.2) * Math.PI * 0.5)
      return [root[0] + spread * s * s + bow * Math.sin(s * 3), root[1] - length * s * s * 0.25 - length * s * 0.75, root[2] - 0.16 * out - 0.05 * s + (random() - 0.5) * 0.01]
    })
    return { kind: TAIL, horse, root, path, width: 0.05 + random() * 0.05, leg: -1, random: random() }
  })
}

/** Forelock: from between the ears down over the face */
function forelockStrands(horse: number, random: () => number, count: number): Strand[] {
  return Array.from({ length: count }, () => {
    const x = (random() - 0.5) * 0.11
    const root = onHead(0.02, 0.08, x)
    const length = 0.12 + random() * 0.16
    const path = Array.from({ length: 5 }, (_, i): V3 => {
      const s = i / 4
      const at = onHead(0.02 + length * s * 0.85, 0.082 - 0.012 * s + 0.01 + (random() - 0.5) * 0.01, x * (1 + s * 0.5))
      return at
    })
    return { kind: FORELOCK, horse, root, path, width: 0.03 + random() * 0.02, leg: -1, random: random() }
  })
}

/** Feathering: long hair behind each fetlock */
function featherStrands(horse: number, random: () => number, perLeg: number): Strand[] {
  return Array.from({ length: 4 * perLeg }, (_, k) => {
    const leg = k % 4
    const [, , fet] = JOINTS[leg < 2 ? 0 : 1]
    const sign = leg % 2 === 0 ? 1 : -1
    const root: V3 = [sign * (fet[0] + (random() - 0.5) * 0.04), fet[1] + 0.05, fet[2] + (leg < 2 ? -0.045 : 0.03)]
    const length = 0.1 + random() * 0.07
    const path = Array.from({ length: 5 }, (_, i): V3 => {
      const s = i / 4
      return [root[0], root[1] - length * s, root[2] + (leg < 2 ? -0.02 : 0.015) * s]
    })
    return { kind: FEATHER, horse, root, path, width: 0.03, leg, random: random() }
  })
}

const sub = (a: V3, b: V3) => new THREE.Vector3(a[0] - b[0], a[1] - b[1], a[2] - b[2])

/** One ribbon: two vertices a ring, wider in the middle of the strand and pointed at the tip */
function ribbon(strand: Strand): { pos: number[]; nor: number[]; aRoot: number[]; aStrand: number[]; aRig: number[]; index: number[] } {
  const out = { pos: [] as number[], nor: [] as number[], aRoot: [] as number[], aStrand: [] as number[], aRig: [] as number[], index: [] as number[] }
  const { path } = strand
  const t = new THREE.Vector3()
  const w = new THREE.Vector3()
  const n = new THREE.Vector3()
  const ref = new THREE.Vector3(1, 0, 0)
  const twist = (strand.random - 0.5) * (strand.kind === TAIL ? 3.4 : 2.4)
  path.forEach((p, i) => {
    const s = i / (path.length - 1)
    t.copy(sub(path[Math.min(i + 1, path.length - 1)], path[Math.max(i - 1, 0)])).normalize()
    // Broad faces to the side for the mane, to the back for the tail, turned a little each time
    if (strand.kind === TAIL || strand.kind === FEATHER) ref.set(1, 0, 0)
    else if (strand.kind === FORELOCK) ref.set(FACE_UP[0] + 1, FACE_UP[1] * 0.2, FACE_UP[2] * 0.2)
    else ref.set(0, 0, 1)
    w.crossVectors(t, ref)
    if (w.lengthSq() < 1e-6) w.set(0, 0, 1)
    w.normalize().applyAxisAngle(t, twist * (0.4 + s * 0.6))
    n.crossVectors(t, w).normalize()
    const half = (strand.width / 2) * Math.pow(1 - s, 0.55) * (0.55 + 0.45 * Math.sin(Math.min(1, s * 3) * Math.PI * 0.5))
    for (const side of [-1, 1]) {
      out.pos.push(p[0] + w.x * half * side, p[1] + w.y * half * side, p[2] + w.z * half * side)
      out.nor.push(n.x, n.y, n.z)
      out.aRoot.push(...strand.root)
      out.aStrand.push(s, strand.random, strand.kind, side)
      // Each point follows the neck as the skin under it does, or the mane would stand off it
      const neck = strand.kind === MANE ? neckT(p[1], p[2]) : strand.kind === FORELOCK ? 1 : 0
      out.aRig.push(neck, strand.kind === FORELOCK ? 1 : 0, strand.leg, strand.horse)
    }
    if (i > 0) out.index.push(i * 2 - 2, i * 2 - 1, i * 2, i * 2 - 1, i * 2 + 1, i * 2)
  })
  return out
}

function strandGeometry(strands: Strand[]): THREE.BufferGeometry {
  const pieces = strands.map((strand) => {
    const r = ribbon(strand)
    const g = new THREE.BufferGeometry()
    g.setAttribute('position', new THREE.Float32BufferAttribute(r.pos, 3))
    g.setAttribute('normal', new THREE.Float32BufferAttribute(r.nor, 3))
    g.setAttribute('aRoot', new THREE.Float32BufferAttribute(r.aRoot, 3))
    g.setAttribute('aStrand', new THREE.Float32BufferAttribute(r.aStrand, 4))
    g.setAttribute('aRig', new THREE.Float32BufferAttribute(r.aRig, 4))
    g.setIndex(r.index)
    return g
  })
  return mergeGeometries(pieces)
}

/** How much hair each horse has: the black one is the shaggiest, the dun the neatest */
const FULLNESS = [1, 1.25, 1.1]

/** All the manes, tails, forelocks and feathering of the herd, one geometry */
export function buildHair(horses = 3): THREE.BufferGeometry {
  const strands = Array.from({ length: horses }, (_, h) => {
    const random = seededRandom(900 + h * 31)
    const f = FULLNESS[h % FULLNESS.length]
    return [...maneStrands(h, random, Math.round(100 * f)), ...tailStrands(h, random, Math.round(70 * f)), ...forelockStrands(h, random, 12), ...featherStrands(h, random, 6)]
  }).flat()
  return strandGeometry(strands)
}


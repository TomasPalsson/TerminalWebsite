import * as THREE from 'three'
import { tube, type Part } from '../../room/geometry'
import { slab, stick, type Vec3 } from './pierShapes'

/** A clinker rowing boat, in its own axes: waterline y = 0, bow toward -z, 3.7 m long */
export const LENGTH = 3.7
const BEAM = 0.7
const KEEL = -0.3
/** How far the lapped planks stand proud of the one below */
const LAP = 0.02

const STRAKES = [0, 0.15, 0.3, 0.45, 0.6, 0.73, 0.86, 1]
const OUTSIDE = ['#4f7d8a', '#5a8794', '#497684', '#55808d']
const INSIDE = '#7d6747'
const TAR = '#1d1a17'

/** Half-beam, keel and gunwale heights at u in [-1 bow, 1 stern] */
export function section(u: number): { b: number; keel: number; sheer: number } {
  const a = Math.abs(u)
  const edge = u < 0 ? a ** 2.2 : a ** 3
  const b = BEAM * Math.max(0, 1 - edge) ** 0.6 + (u > 0 ? 0.17 * a ** 6 : 0)
  return { b, keel: KEEL + 0.24 * a ** 2.4, sheer: 0.36 + (u < 0 ? 0.3 : 0.12) * u * u }
}

/** A point on the hull: u along, v from keel (0) to gunwale (1), side ±1 */
export function hullAt(u: number, v: number, side: number): THREE.Vector3 {
  const { b, keel, sheer } = section(u)
  return new THREE.Vector3(side * b * Math.sin((v * Math.PI) / 2) ** 0.85, keel + (sheer - keel) * v, u * (LENGTH / 2))
}

function outward(u: number, v: number, side: number): THREE.Vector3 {
  const e = 0.01
  const du = hullAt(Math.min(1, u + e), v, side).sub(hullAt(Math.max(-1, u - e), v, side))
  const dv = hullAt(u, Math.min(1, v + e), side).sub(hullAt(u, Math.max(0, v - e), side))
  const n = du.cross(dv).normalize()
  return n.x * side < 0 ? n.negate() : n
}

const STEPS = 24

/** One plank: a strip along the hull from v0 to v1, offset out by `lift` at its lower edge and tapering up */
function strake(v0: number, v1: number, side: number, lift: number, inside: boolean): THREE.BufferGeometry {
  const profile = [[0, 1], [0.1, 0.95], [1, 0.2]]
  const pos: number[] = []
  const idx: number[] = []
  for (let i = 0; i <= STEPS; i++) {
    const u = -1 + (2 * i) / STEPS
    for (const [s, k] of profile) {
      const v = v0 + (v1 - v0) * s
      const p = hullAt(u, v, side).addScaledVector(outward(u, v, side), lift * k * (inside ? -1 : 1) - (inside ? 0.025 : 0))
      pos.push(p.x, p.y, p.z)
    }
  }
  const n = profile.length
  for (let i = 0; i < STEPS; i++) {
    for (let j = 0; j < n - 1; j++) {
      const a = i * n + j
      const quad = side * (inside ? -1 : 1) > 0 ? [a, a + 1, a + n, a + 1, a + n + 1, a + n] : [a, a + n, a + 1, a + 1, a + n, a + n + 1]
      idx.push(...quad)
    }
  }
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  g.setIndex(idx)
  g.computeVertexNormals()
  return g
}

/** The shell: lapped planks outside, bare boards inside */
function shell(): Part[] {
  const parts: Part[] = []
  STRAKES.slice(0, -1).forEach((v0, k) => {
    for (const side of [-1, 1]) {
      const weathered = k < 2 ? '#2a4046' : OUTSIDE[(k + (side > 0 ? 1 : 0)) % OUTSIDE.length]
      parts.push({ shape: strake(v0, STRAKES[k + 1], side, LAP, false), color: weathered })
      parts.push({ shape: strake(v0, STRAKES[k + 1], side, LAP, true), color: k % 2 ? INSIDE : '#74603f' })
    }
  })
  return parts
}

const railPoints = (side: number, v = 1): Vec3[] => Array.from({ length: 21 }, (_, i) => hullAt(-1 + i / 10, v, side).toArray() as Vec3)

/** Gunwales, stem, transom, ribs, floorboards and seats */
function frame(): Part[] {
  const parts: Part[] = []
  for (const side of [-1, 1]) {
    parts.push({ shape: tube(railPoints(side).map(([x, y, z]): Vec3 => [x + side * 0.012, y + 0.015, z]), 0.026, 5, 40), color: TAR })
    parts.push({ shape: tube(railPoints(side, 0.93).map(([x, y, z]): Vec3 => [x - side * 0.04, y, z]), 0.02, 4, 30), color: '#3a2f24' })
  }
  parts.push({ shape: tube([[0, 0.34, -1.82], [0, 0.55, -1.86], [0, 0.72, -1.78]], 0.026, 6), color: TAR })
  const stern = section(1)
  parts.push({ shape: slab(stern.b * 2 + 0.03, 0.34, 0.035, 0.008), color: '#2a4a4c', at: [0, 0.2, LENGTH / 2 + 0.005], turn: [-0.18, 0, 0] })
  for (let i = 0; i < 9; i++) {
    const u = -0.72 + i * 0.18
    const left = Array.from({ length: 9 }, (_, k) => hullAt(u, 1 - k * 0.11, -1).add(new THREE.Vector3(0.03, 0.02, 0)))
    const right = Array.from({ length: 9 }, (_, k) => hullAt(u, 0.12 + k * 0.11, 1).add(new THREE.Vector3(-0.03, 0.02, 0)))
    parts.push({ shape: tube([...left, ...right].map((p) => p.toArray() as Vec3), 0.017, 4, 22), color: '#4b3b2b' })
  }
  for (const x of [-0.17, 0, 0.17]) parts.push({ shape: slab(0.15, 0.025, 2.5, 0.004), color: '#5f4e3a', at: [x, -0.15, 0.05] })
  for (const u of [-0.45, 0.02, 0.5]) {
    const w = section(u).b * 2 * 0.94
    parts.push({ shape: slab(w, 0.045, 0.27, 0.008), color: '#8a7456', at: [0, 0.1 + 0.2 * u * u, u * (LENGTH / 2)] })
    parts.push({ shape: slab(w - 0.12, 0.022, 0.2, 0.01), color: '#dfe9f5', at: [0.02, 0.14 + 0.2 * u * u, u * (LENGTH / 2)] })
  }
  return parts
}

/** Two oars shipped: blades toward the bow, loom over the thwarts, leather at the rowlock */
function oars(): Part[] {
  return [-1, 1].flatMap((side): Part[] => {
    const x = side * 0.3
    return [
      stick([x, 0.2, 1.1], [x + side * 0.02, 0.2, -1.0], 0.022, '#9a8460', 0.026, 8),
      stick([x, 0.2, 1.1], [x, 0.2, 1.25], 0.03, '#2a2018', 0.03, 8),
      { shape: slab(0.12, 0.016, 0.78, 0.004), color: '#8d775a', at: [x + side * 0.02, 0.2, -1.38] },
      { shape: slab(0.12, 0.018, 0.04), color: '#3a8a8a', at: [x + side * 0.02, 0.2, -1.74] },
      { shape: slab(0.07, 0.012, 0.14, 0.003), color: '#dfe9f5', at: [x + side * 0.02, 0.215, -1.35] },
    ]
  })
}

/** The bow lantern: a stool, a cage, a handle */
export const BOW_LANTERN: Vec3 = [0.02, 0.2, -1.2]

function bowLantern(): Part[] {
  const [x, y, z] = BOW_LANTERN
  const iron = '#18191b'
  const wires = [[-1, -1], [-1, 1], [1, -1], [1, 1]].map(([a, b]): Part => ({ shape: new THREE.CylinderGeometry(0.005, 0.005, 0.15, 5), color: iron, at: [x + a * 0.045, y + 0.05, z + b * 0.045] }))
  return [
    { shape: slab(0.2, 0.09, 0.2, 0.01), color: '#5f4e3a', at: [x, -0.1, z] },
    { shape: slab(0.14, 0.02, 0.14, 0.004), color: iron, at: [x, y - 0.03, z] },
    ...wires,
    { shape: new THREE.CylinderGeometry(0.02, 0.09, 0.05, 4), color: iron, at: [x, y + 0.14, z], turn: [0, Math.PI / 4, 0] },
    { shape: tube([[x - 0.07, y + 0.15, z], [x, y + 0.26, z], [x + 0.07, y + 0.15, z]], 0.005, 4), color: iron },
  ]
}

export const hullParts = (): Part[] => [...shell(), ...frame(), ...oars(), ...bowLantern()]

/** Where the lines tie on: bow and stern cleats, in boat axes */
export const BOW_CLEAT: Vec3 = [0.03, 0.46, -1.7]
export const STERN_CLEAT: Vec3 = [0.12, 0.34, 1.72]

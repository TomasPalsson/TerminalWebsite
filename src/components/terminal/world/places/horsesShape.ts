import * as THREE from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { skin, type Sdf } from '../../room/cat/surfaceNets'
import { HEAD, JOINTS, LEGS, NECK_BASE, POLL, TORSO, onHead, type V3 } from './horsesSdf'

const smooth = THREE.MathUtils.smoothstep

/** Nose to tail of the rig: how far along the neck a point is, 0 at its base and 1 at the poll */
const NECK_LENGTH = Math.hypot(POLL[0] - NECK_BASE[0], POLL[1] - NECK_BASE[1], POLL[2] - NECK_BASE[2])
const NECK_DIR = [(POLL[1] - NECK_BASE[1]) / NECK_LENGTH, (POLL[2] - NECK_BASE[2]) / NECK_LENGTH]

export function neckT(y: number, z: number): number {
  const along = ((y - NECK_BASE[1]) * NECK_DIR[0] + (z - NECK_BASE[2]) * NECK_DIR[1]) / NECK_LENGTH
  return smooth(along, 0.05, 0.95) * smooth(y, 0.98, 1.15)
}

/** Which leg a point of skin follows (front left, front right, hind left, hind right) and how much */
export function legOf(x: number, y: number, z: number): [number, number] {
  const hindLeg = z < -0.05
  const gate = (1 - smooth(Math.abs(z - (hindLeg ? -0.46 : 0.4)), 0.22, 0.46)) * smooth(Math.abs(x), 0.03, 0.12) * (1 - smooth(y, 0.8, 1.1))
  return [(hindLeg ? 2 : 0) + (x < 0 ? 1 : 0), gate]
}

/** What a vertex remembers for the shader: neck, head, leg and its weight, then ear, hair length */
type Rig = (x: number, y: number, z: number) => [number, number, number, number, number, number, number, number]

/** A flat spot in the distance field gives a normal of nothing, which the shader cannot normalise */
function mendNormals(geometry: THREE.BufferGeometry) {
  const n = geometry.attributes.normal
  for (let i = 0; i < n.count; i++) if (Math.hypot(n.getX(i), n.getY(i), n.getZ(i)) < 0.5) n.setXYZ(i, 0, 1, 0)
}

function rigged(geometry: THREE.BufferGeometry, rig: Rig): THREE.BufferGeometry {
  mendNormals(geometry)
  const p = geometry.attributes.position
  const [a, b] = [new Float32Array(p.count * 4), new Float32Array(p.count * 4)]
  for (let i = 0; i < p.count; i++) {
    const r = rig(p.getX(i), p.getY(i), p.getZ(i))
    a.set(r.slice(0, 4), i * 4)
    b.set(r.slice(4), i * 4)
  }
  geometry.setAttribute('aRig', new THREE.BufferAttribute(a, 4))
  geometry.setAttribute('aTone', new THREE.BufferAttribute(b, 4))
  geometry.deleteAttribute('uv')
  return geometry
}

const bounds = (min: V3, max: V3) => ({ min, max })

const torsoRig: Rig = (x, y, z) => {
  const [leg, w] = legOf(x, y, z)
  const belly = 0.016 + 0.02 * smooth(y, 0.85, 0.7) + 0.012 * smooth(z, 0.9, 1.1)
  return [neckT(y, z), 0, w > 0.001 ? leg : -1, w, 0, belly, 0, 0]
}
const legRig: Rig = (x, y, z) => {
  const [leg, w] = legOf(x, y, z)
  return [0, 0, leg, w, 0, 0.006 + 0.01 * smooth(y, 0.2, 0.6), 0, 0]
}
const headRig: Rig = () => [1, 1, -1, 0, 0, 0.007, 0, 0]

/** A cupped, pointed ear for one side, as a thin shell standing on the poll */
function earGeometry(side: number): THREE.BufferGeometry {
  const g = new THREE.SphereGeometry(1, 10, 8)
  const p = g.attributes.position
  for (let i = 0; i < p.count; i++) {
    const up = (p.getY(i) + 1) / 2
    const width = 0.042 * Math.pow(1 - up, 0.7) * Math.sqrt(Math.min(1, up * 6 + 0.5))
    const around = Math.hypot(p.getX(i), p.getZ(i)) || 1
    const [x, z] = [p.getX(i) / around, p.getZ(i) / around]
    p.setXYZ(i, x * width, up * 0.145, (z > 0 ? -0.5 * z * (1 - x * x) : z) * width * 0.4)
  }
  g.computeVertexNormals()
  g.rotateZ(side * -0.2)
  g.rotateX(0.22)
  g.translate(side * 0.066, POLL[1] + 0.005, POLL[2] - 0.03)
  return rigged(g, () => [1, 1, -1, 0, side, 0.003, 0, 0])
}

/** Origin of an ear, for the shader to turn it about */
export const EAR_BASE: V3 = [0.066, POLL[1] + 0.005, POLL[2] - 0.03]

/** Torso, head and legs skinned at the finest cell each can use, ears on top; one geometry for the whole horse */
export function buildHorse(coarse = 1): THREE.BufferGeometry {
  const piece = (sdf: Sdf, min: V3, max: V3, cell: number, rig: Rig) => rigged(skin(sdf, bounds(min, max), cell * coarse), rig)
  return mergeGeometries([
    piece(TORSO, [-0.4, 0.5, -0.9], [0.4, 1.74, 1.12], 0.075, torsoRig),
    piece(HEAD, [-0.16, 1.1, 0.8], [0.16, 1.78, 1.5], 0.031, headRig),
    piece(LEGS, [-0.3, -0.02, -0.82], [0.3, 0.84, 0.7], 0.052, legRig),
    earGeometry(-1),
    earGeometry(1),
  ])
}

/** Height of the crest on the middle line at z, for mane roots to sit on */
export function crestAt(z: number): number {
  let [lo, hi] = [1.0, 2.0]
  for (let i = 0; i < 24; i++) {
    const mid = (lo + hi) / 2
    if (TORSO(0, mid, z) < 0) lo = mid
    else hi = mid
  }
  return lo
}

export const MUZZLE = onHead(0.52, -0.02)
export const MOUTH = onHead(0.5, -0.05)
export { JOINTS }

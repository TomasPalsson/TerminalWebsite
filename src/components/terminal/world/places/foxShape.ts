import * as THREE from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { skin, type Sdf } from '../../room/cat/surfaceNets'
import { EAR_BASE, LEGS, TAIL, type Vec3 } from './foxRig'

const ellipsoid = ([cx, cy, cz]: Vec3, [rx, ry, rz]: Vec3): Sdf => (x, y, z) => {
  const [a, b, c] = [(x - cx) / rx, (y - cy) / ry, (z - cz) / rz]
  const k0 = Math.hypot(a, b, c)
  const k1 = Math.hypot(a / rx, b / ry, c / rz)
  return k1 === 0 ? -Math.min(rx, ry, rz) : (k0 * (k0 - 1)) / k1
}

const capsule = (a: Vec3, b: Vec3, r0: number, r1 = r0): Sdf => {
  const d = [b[0] - a[0], b[1] - a[1], b[2] - a[2]]
  const len2 = d[0] ** 2 + d[1] ** 2 + d[2] ** 2
  return (x, y, z) => {
    const t = Math.min(1, Math.max(0, ((x - a[0]) * d[0] + (y - a[1]) * d[1] + (z - a[2]) * d[2]) / len2))
    return Math.hypot(x - a[0] - d[0] * t, y - a[1] - d[1] * t, z - a[2] - d[2] * t) - (r0 + (r1 - r0) * t)
  }
}

/** Union that melts the two shapes together over a distance k */
const melt = (a: number, b: number, k: number) => {
  const h = Math.max(k - Math.abs(a - b), 0) / k
  return Math.min(a, b) - (h * h * k) / 4
}

const along = (s: number): Vec3 => [TAIL.root[0], TAIL.root[1] + TAIL.dir.y * s, TAIL.root[2] + TAIL.dir.z * s]

const TORSO: [Sdf, number][] = [
  [ellipsoid([0, 0.238, 0.1], [0.088, 0.1, 0.135]), 0],
  [ellipsoid([0, 0.236, -0.095], [0.09, 0.098, 0.14]), 0.06],
  [capsule([0, 0.235, -0.07], [0, 0.235, 0.0], 0.088), 0.05],
  // The ruff round the neck, and the neck itself
  [capsule([0, 0.285, 0.185], [0, 0.335, 0.285], 0.062, 0.05), 0.05],
  [ellipsoid([0, 0.3, 0.225], [0.08, 0.07, 0.075]), 0.05],
]

const HEAD: [Sdf, number][] = [
  [ellipsoid([0, 0.372, 0.322], [0.058, 0.052, 0.06]), 0.03],
  [ellipsoid([0.043, 0.352, 0.325], [0.037, 0.034, 0.045]), 0.03],
  [ellipsoid([-0.043, 0.352, 0.325], [0.037, 0.034, 0.045]), 0.03],
  [capsule([0, 0.352, 0.36], [0, 0.345, 0.402], 0.032, 0.02), 0.03],
  [ellipsoid([0, 0.333, 0.38], [0.022, 0.014, 0.028]), 0.02],
]

function limbs(): [Sdf, number][] {
  const parts: [Sdf, number][] = []
  LEGS.forEach((l, i) => {
    const top = l.radius
    parts.push([capsule(l.hip, l.knee, top, top * 0.8), 0.04], [capsule(l.knee, l.ankle, top * 0.8, Math.max(top * 0.6, 0.026)), 0.03], [capsule(l.ankle, l.paw, Math.max(top * 0.6, 0.026), Math.max(top * 0.62, 0.027)), 0.02])
    // Big furred paws, like snowshoes
    parts.push([ellipsoid([l.paw[0], 0.018, l.paw[2] + 0.008], [0.03, 0.02, 0.043]), 0.02])
    // The haunch
    if (i >= 2) parts.push([ellipsoid([l.hip[0] * 0.9, 0.2, l.hip[2] - 0.005], [0.052, 0.085, 0.095]), 0.04])
  })
  return parts
}

function tail(): [Sdf, number][] {
  return [
    [capsule(along(0.02), along(0.2), 0.05, 0.072), 0.05],
    [capsule(along(0.18), along(0.38), 0.072, 0.077), 0.05],
    [capsule(along(0.36), along(0.54), 0.075, 0.03), 0.06],
  ]
}

const PARTS: [Sdf, number][] = [...TORSO, ...HEAD, ...limbs(), ...tail()]

export const foxSdf: Sdf = (x, y, z) => {
  let d = Infinity
  for (const [part, k] of PARTS) d = k ? melt(d, part(x, y, z), k) : Math.min(d, part(x, y, z))
  // Stands flat on the snow
  return Math.max(d, 0.004 - y)
}

const smooth = THREE.MathUtils.smoothstep
const dist2 = (p: Vec3, a: Vec3, b: Vec3): number => {
  const [dx, dy, dz] = [b[0] - a[0], b[1] - a[1], b[2] - a[2]]
  const t = Math.min(1, Math.max(0, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy + (p[2] - a[2]) * dz) / (dx * dx + dy * dy + dz * dz)))
  return Math.hypot(p[0] - a[0] - dx * t, p[1] - a[1] - dy * t, p[2] - a[2] - dz * t)
}

/** [leg, hip, knee, ankle] for a point: which leg it belongs to and how far down it follows each joint */
function legWeights(p: Vec3): [number, number, number, number] {
  let best = 0
  let weight = 0
  LEGS.forEach((l, i) => {
    const d = Math.min(dist2(p, l.hip, l.knee), dist2(p, l.knee, l.ankle), dist2(p, l.ankle, l.paw))
    const w = 1 - smooth(d, l.radius * 0.95, l.radius * 1.6)
    if (w > weight) [best, weight] = [i + 1, w]
  })
  if (weight < 0.02 || p[1] > 0.3) return [0, 0, 0, 0]
  const y = p[1]
  const front = best <= 2
  const hipW = weight * (1 - smooth(y, 0.13, 0.26))
  const kneeW = 1 - smooth(y, front ? 0.09 : 0.11, front ? 0.15 : 0.17)
  const ankleW = 1 - smooth(y, front ? 0.03 : 0.05, front ? 0.075 : 0.1)
  return [best, hipW, kneeW, ankleW]
}

/** Hair length as a multiple of the coat: short on the face, shaggy on ruff, cheeks and brush */
function hairAt([x, y, z]: Vec3): number {
  const face = 1 - smooth(Math.hypot(x * 0.8, y - 0.36, z - 0.37), 0.04, 0.085)
  const cheeks = smooth(Math.abs(x), 0.02, 0.045) * smooth(z, 0.29, 0.33) * (1 - smooth(z, 0.37, 0.42))
  const ruff = Math.max(0, 1 - Math.hypot(x * 0.8, y - 0.3, z - 0.24) / 0.12)
  const brush = smooth(-z, 0.25, 0.37)
  const lower = 1 - smooth(y, 0.02, 0.14) * 0.45
  const base = 1 + ruff * 0.7 + cheeks * 0.5 + brush * 0.55
  return Math.max(0.16, (base * lower) * (1 - face * 0.8))
}

function rigged(geometry: THREE.BufferGeometry, rig: (p: Vec3) => number[]): THREE.BufferGeometry {
  const p = geometry.attributes.position
  const legs = new Float32Array(p.count * 4)
  const body = new Float32Array(p.count * 4)
  for (let i = 0; i < p.count; i++) {
    const r = rig([p.getX(i), p.getY(i), p.getZ(i)])
    legs.set(r.slice(0, 4), i * 4)
    body.set(r.slice(4, 8), i * 4)
  }
  geometry.setAttribute('aRig', new THREE.BufferAttribute(legs, 4))
  geometry.setAttribute('aBody', new THREE.BufferAttribute(body, 4))
  geometry.deleteAttribute('uv')
  return geometry
}

const NECK_FROM = 0.185
/** How much a point turns with the head: none on the chest, all of it from the cheeks forward */
const headWeight = ([, y, z]: Vec3, leg: number) => (leg ? 0 : smooth(z, NECK_FROM + 0.02, 0.3) * (y > 0.27 ? 1 : 0.4))

function bodyRig(p: Vec3): number[] {
  const [leg, hip, knee, ankle] = legWeights(p)
  return [leg, hip, knee, ankle, headWeight(p, leg), p[2] < -0.205 ? 1 : 0, 0, hairAt(p)]
}

/** A short, rounded, thickly furred ear: a cupped dome standing on the skull */
function earGeometry(side: number): THREE.BufferGeometry {
  const g = new THREE.SphereGeometry(1, 20, 16)
  const p = g.attributes.position
  for (let i = 0; i < p.count; i++) {
    const up = (p.getY(i) + 1) / 2
    const width = 0.037 * Math.pow(1 - up, 0.5) * Math.sqrt(Math.min(1, up * 7 + 0.5))
    const around = Math.hypot(p.getX(i), p.getZ(i)) || 1
    const [x, z] = [p.getX(i) / around, p.getZ(i) / around]
    const cup = z > 0 ? -0.5 * z * (1 - x * x) : z
    p.setXYZ(i, x * width, up * 0.062 - 0.01, cup * width * 0.6)
  }
  g.computeVertexNormals()
  g.rotateX(0.14)
  g.rotateZ(side * -0.3)
  g.translate(...EAR_BASE(side))
  return rigged(g, () => [0, 0, 0, 0, 1, 0, side, 0.55])
}

const HEAD_ONLY = (eye: number) => [0, 0, 0, 0, 1, 0, 0, eye]

/** Bakes a colour into a piece and marks it as part of the head; `eye` 9 lets the lids close on it */
function detail(g: THREE.BufferGeometry, color: string, eye = 0): THREE.BufferGeometry {
  const c = new THREE.Color(color)
  const colors = new Float32Array(g.attributes.position.count * 3)
  for (let i = 0; i < g.attributes.position.count; i++) c.toArray(colors, i * 3)
  g.setAttribute('color', new THREE.BufferAttribute(colors, 3))
  g.deleteAttribute('uv')
  return rigged(g, () => HEAD_ONLY(eye))
}

/** Where the face's surface is at this height and distance from the middle, found by walking in from the front */
function faceAt(x: number, y: number): number {
  let z = 0.6
  while (z > 0.2 && foxSdf(x, y, z) > 0) z -= 0.0015
  return z
}

/** Eyes, nose and the line of the mouth; dark on white, so they carry the face */
export function buildDetails(): THREE.BufferGeometry {
  const parts = [-1, 1].map((side) => {
    const eye = new THREE.SphereGeometry(0.0105, 12, 9).scale(1, 0.85, 0.75).rotateY(side * 0.5)
    return detail(eye.translate(side * 0.042, 0.381, faceAt(side * 0.042, 0.381) + 0.001), '#0b0b0e', 9)
  })
  const nose = new THREE.SphereGeometry(0.0095, 12, 9).scale(1.15, 0.8, 0.85).translate(0, 0.349, faceAt(0, 0.349) - 0.003)
  const mouth = [1, -1].map((side) => {
    const line = new THREE.CatmullRomCurve3([[0, 0.343, 0.418], [0, 0.333, 0.414], [0.01, 0.326, 0.405], [0.022, 0.329, 0.385]].map(([x, y, z]) => new THREE.Vector3(x * side, y, z)))
    return detail(new THREE.TubeGeometry(line, 14, 0.0012, 5, false), '#17161a')
  })
  return mergeGeometries([...parts, detail(nose, '#101014'), ...mouth])
}

const CELL = 0.026

/** The fur's skin: body, head, legs and tail from one distance field, and the ears on top */
export function buildFox(): THREE.BufferGeometry {
  const body = rigged(skin(foxSdf, { min: [-0.15, -0.004, -0.85], max: [0.15, 0.46, 0.5] }, CELL), (p) => bodyRig(p))
  const ears = [-1, 1].map(earGeometry)
  return mergeGeometries([body, ...ears])
}

import * as THREE from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { EAR_BASE, EYE_Y, LEGS, TAIL, type Vec3 } from './foxRig'

/**
 * The downloaded arctic fox is a statue: one skin, no bones, its brush held in a curl. Here it is made into the fox
 * the shader can move: the brush is laid out straight, and every vertex is told which leg it belongs to, how much it
 * follows each joint, the head, the ears and the tail, and how long its hair is. Eyes are set into the face.
 */

/** The middle of the brush as the model carries it, (y, z): back from the rump, then curling up */
const CURL: [number, number][] = [[0.2035, -0.198], [0.205, -0.25], [0.225, -0.29], [0.27, -0.302], [0.32, -0.302], [0.375, -0.305]]
/** The brush is drawn out a little as it is straightened: an arctic fox's is a third of its length */
const STRETCH = 1.18
/** Where the eyes look out of the face, and the tip of the nose */
export const EYE = { x: 0.035, y: EYE_Y, radius: 0.0105 }
const NOSE: Vec3 = [0, 0.275, 0.342]

const ss = (v: number, lo: number, hi: number) => THREE.MathUtils.smoothstep(v, lo, hi)

type Sample = { y: number; z: number; s: number; turn: number }

/** Angle of a direction in the plane the fox is cut in half by, measured the way the shader's turnX turns */
const angle = (y: number, z: number) => Math.atan2(z, y)

/** Points along the curled brush with the distance from its root and the turn that lays each straight */
function curl(): Sample[] {
  const [, ry, rz] = TAIL.root
  const at = (k: number) => new THREE.Vector3(0, ry + TAIL.dir.y * k, rz + TAIL.dir.z * k)
  // One point before the root and one after, both on the straight line, so the curve leaves the rump along it
  const path = new THREE.CatmullRomCurve3([at(-0.058), at(0), ...CURL.map(([y, z]) => new THREE.Vector3(0, y, z))], false, 'centripetal')
  const points = path.getPoints(96).filter((p) => p.z <= rz)
  const straight = angle(TAIL.dir.y, TAIL.dir.z)
  let s = 0
  return points.map((p, i) => {
    const [a, b] = [points[Math.max(0, i - 1)], points[Math.min(points.length - 1, i + 1)]]
    if (i > 0) s += p.distanceTo(points[i - 1])
    return { y: p.y, z: p.z, s, turn: i === 0 ? 0 : straight - angle(b.y - a.y, b.z - a.z) }
  })
}

const turned = (y: number, z: number, a: number): [number, number] => [y * Math.cos(a) - z * Math.sin(a), y * Math.sin(a) + z * Math.cos(a)]

/** Lays the brush out straight behind the fox; returns which vertices are brush */
function straighten(g: THREE.BufferGeometry): Uint8Array {
  const [p, n] = [g.attributes.position, g.attributes.normal]
  const samples = curl()
  const brush = new Uint8Array(p.count)
  for (let i = 0; i < p.count; i++) {
    const [y, z] = [p.getY(i), p.getZ(i)]
    if (z >= TAIL.root[2]) continue
    brush[i] = 1
    let near = samples[0]
    let best = Infinity
    for (const c of samples) {
      const d = (y - c.y) ** 2 + (z - c.z) ** 2
      if (d < best) [near, best] = [c, d]
    }
    const [oy, oz] = turned(y - near.y, z - near.z, near.turn)
    const along = near.s * STRETCH
    p.setY(i, TAIL.root[1] + TAIL.dir.y * along + oy)
    p.setZ(i, TAIL.root[2] + TAIL.dir.z * along + oz)
    if (n) {
      const [ny, nz] = turned(n.getY(i), n.getZ(i), near.turn)
      n.setY(i, ny)
      n.setZ(i, nz)
    }
  }
  return brush
}

const dist = (p: Vec3, a: Vec3, b: Vec3): number => {
  const [dx, dy, dz] = [b[0] - a[0], b[1] - a[1], b[2] - a[2]]
  const t = Math.min(1, Math.max(0, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy + (p[2] - a[2]) * dz) / (dx * dx + dy * dy + dz * dz)))
  return Math.hypot(p[0] - a[0] - dx * t, p[1] - a[1] - dy * t, p[2] - a[2] - dz * t)
}

/** Everything below this is leg and nothing else: the belly hangs above it */
const ALL_LEG = 0.125

/** [leg, hip, knee, ankle] for a point: which leg it belongs to (1..4, 0 none) and how far it follows each joint */
export function legWeights(p: Vec3): [number, number, number, number] {
  let best = 0
  let nearest = Infinity
  LEGS.forEach((l, i) => {
    const d = Math.min(dist(p, l.hip, l.knee), dist(p, l.knee, l.ankle), dist(p, l.ankle, l.paw)) / l.radius
    if (d < nearest) [best, nearest] = [i + 1, d]
  })
  const y = p[1]
  // Toes and heels stick out further from the bone than the leg is thick, and must still go with it
  const weight = Math.max(1 - ss(nearest, 0.95, 1.7), 1 - ss(y, ALL_LEG - 0.035, ALL_LEG))
  if (weight < 0.01 || y > 0.27) return [0, 0, 0, 0]
  const front = best <= 2
  // Above the belly line the leg's pull fades into the shoulder and the haunch
  const whole = Math.min(1, weight * 2.5)
  const hip = weight * (1 - ss(y, front ? 0.13 : 0.15, front ? 0.22 : 0.26))
  const knee = whole * (1 - ss(y, front ? 0.105 : 0.115, front ? 0.15 : 0.165))
  const ankle = whole * (1 - ss(y, front ? 0.03 : 0.06, front ? 0.07 : 0.105))
  return [best, hip, knee, ankle]
}

/** How much a point turns with the head: none on the chest and shoulders, all of it from the cheeks forward */
export const headWeight = ([, y, z]: Vec3) => ss(z, 0.15, 0.245) * ss(y, 0.2, 0.255)

/** How much of an ear a point is, signed by its side */
export function earWeight([x, y]: Vec3): number {
  const base = EAR_BASE(1)
  return Math.sign(x) * ss(y, base[1] - 0.008, base[1] + 0.022) * ss(Math.abs(x), 0.014, 0.03)
}

/** Hair length as a multiple of the coat: none on the nose, short on face and paws, shaggy on the ruff and brush */
export function hairAt([x, y, z]: Vec3, brush: boolean, eyeZ: number): number {
  if (brush) return 1 + 0.7 * ss(TAIL.root[2] - z, 0, 0.09)
  const face = 1 - ss(Math.hypot(x, y - NOSE[1], z - NOSE[2]), 0.035, 0.12)
  const eye = 1 - ss(Math.hypot(Math.abs(x) - EYE.x, y - EYE.y, z - eyeZ), 0.012, 0.03)
  const ruff = Math.max(0, 1 - Math.hypot(x * 0.6, y - 0.24, z - 0.19) / 0.1)
  const legs = 1 - ss(y, 0.015, 0.14)
  const ears = Math.abs(earWeight([x, y, z]))
  const haunch = ss(-z, 0.02, 0.13) * ss(y, 0.12, 0.18)
  const length = (1 + ruff * 0.5 + haunch * 0.25) * (1 - legs * 0.6) * (1 - face * 0.95) * (1 - ears * 0.6) * (1 - eye * 0.9)
  return Math.max(0, length)
}

/** How far forward the skin reaches on the line (x, y): the face as seen from in front, found triangle by triangle */
export function faceAt(g: THREE.BufferGeometry, x: number, y: number): number {
  const p = g.attributes.position
  const count = g.index ? g.index.count : p.count
  let front = -Infinity
  for (let i = 0; i < count; i += 3) {
    const [a, b, c] = [0, 1, 2].map((k) => (g.index ? g.index.getX(i + k) : i + k))
    const [ax, ay, bx, by, cx, cy] = [p.getX(a) - x, p.getY(a) - y, p.getX(b) - x, p.getY(b) - y, p.getX(c) - x, p.getY(c) - y]
    const area = (bx - ax) * (cy - ay) - (cx - ax) * (by - ay)
    if (Math.abs(area) < 1e-12) continue
    const [u, v] = [(bx * cy - cx * by) / area, (cx * ay - ax * cy) / area]
    const w = 1 - u - v
    if (u < 0 || v < 0 || w < 0) continue
    front = Math.max(front, u * p.getZ(a) + v * p.getZ(b) + w * p.getZ(c))
  }
  return front
}

function setRig(g: THREE.BufferGeometry, rig: (p: Vec3, i: number) => number[]): THREE.BufferGeometry {
  const p = g.attributes.position
  const legs = new Float32Array(p.count * 4)
  const body = new Float32Array(p.count * 4)
  for (let i = 0; i < p.count; i++) {
    const r = rig([p.getX(i), p.getY(i), p.getZ(i)], i)
    legs.set(r.slice(0, 4), i * 4)
    body.set(r.slice(4, 8), i * 4)
  }
  g.setAttribute('aRig', new THREE.BufferAttribute(legs, 4))
  g.setAttribute('aBody', new THREE.BufferAttribute(body, 4))
  return g
}

/** Dark, wet eyes: the model's are painted shut. The 9 lets the shader's lids close on them. */
function eyes(eyeZ: number): THREE.BufferGeometry {
  const pair = [-1, 1].map((side) => {
    const eye = new THREE.SphereGeometry(EYE.radius, 12, 9).scale(1, 0.88, 0.6).rotateY(side * 0.55)
    return eye.translate(side * EYE.x, EYE.y, eyeZ - 0.0015)
  })
  const g = mergeGeometries(pair)
  g.deleteAttribute('uv')
  return setRig(g, () => [0, 0, 0, 0, 1, 0, 0, 9])
}

export type FoxParts = { fur: THREE.BufferGeometry; details: THREE.BufferGeometry }

/**
 * The ball the fox is culled by, in its own metres: the shader poses it (a pounce, a brush swung out, a coat of
 * shells standing off it), so it is given room well beyond how the model stands
 */
const ROOM = new THREE.Sphere(new THREE.Vector3(0, 0.3, 0), 1.3)

/**
 * The model's geometry (plain, in metres: see `plainGeometry`) made into the fox the shader poses: a copy with the
 * brush straightened and `aRig` (leg, hip, knee, ankle) and `aBody` (head, brush, ear, hair length) on every vertex,
 * and its eyes.
 */
export function dressFox(source: THREE.BufferGeometry): FoxParts {
  const fur = source.clone()
  const eyeZ = faceAt(fur, EYE.x, EYE.y)
  const brush = straighten(fur)
  setRig(fur, (p, i) => {
    if (brush[i]) return [0, 0, 0, 0, 0, 1, 0, hairAt(p, true, eyeZ)]
    return [...legWeights(p), headWeight(p), 0, earWeight(p), hairAt(p, false, eyeZ)]
  })
  fur.computeBoundingBox()
  const details = eyes(eyeZ)
  // Both are culled by the whole animal's room, not by where their own points lay before the shader moved them
  fur.boundingSphere = ROOM.clone()
  details.boundingSphere = ROOM.clone()
  return { fur, details }
}

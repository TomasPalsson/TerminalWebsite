import * as THREE from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { skin } from '../../room/cat/surfaceNets'
import { noise2 } from '../terrain'

/** The whale lies along z with its nose at +z, its back at +y; metres, about 13 of them nose to flukes */

const ss = (lo: number, hi: number, v: number) => {
  const t = Math.min(1, Math.max(0, (v - lo) / (hi - lo)))
  return t * t * (3 - 2 * t)
}
const mix = (a: number, b: number, k: number) => a + (b - a) * k

/** z, half-width, half-height, how far the middle of the section sits above the axis */
const SECTIONS: [number, number, number, number][] = [
  [-5.5, 0.2, 0.3, 0.34], [-4.6, 0.26, 0.4, 0.3], [-3.2, 0.55, 0.78, 0.2], [-1.5, 1.0, 1.28, 0.08],
  [0.5, 1.42, 1.58, 0], [2.3, 1.55, 1.62, -0.04], [4.0, 1.5, 1.32, -0.14], [5.4, 1.18, 0.85, -0.38],
]
const [TAIL, NOSE] = [-5.95, 6.6]
const STEP = 0.05
const TABLE = Array.from({ length: Math.round((NOSE - TAIL) / STEP) + 2 }, (_, i) => section(TAIL + i * STEP))

/** Cardinal spline through the sections, closed with rounded ends at the tail and the nose */
function section(z: number): [number, number, number] {
  const first = SECTIONS[0]
  const last = SECTIONS[SECTIONS.length - 1]
  if (z <= first[0]) return round(first, z, TAIL, first[0])
  if (z >= last[0]) return round(last, z, NOSE, last[0])
  let i = 0
  while (SECTIONS[i + 1][0] < z) i++
  const [a, b] = [SECTIONS[i], SECTIONS[i + 1]]
  const [pa, pb] = [SECTIONS[Math.max(0, i - 1)], SECTIONS[Math.min(SECTIONS.length - 1, i + 2)]]
  const h = b[0] - a[0]
  const t = (z - a[0]) / h
  const hermite = (k: number) => {
    const [m0, m1] = [(b[k] - pa[k]) / (b[0] - pa[0]), (pb[k] - a[k]) / (pb[0] - a[0])]
    const [t2, t3] = [t * t, t * t * t]
    return (2 * t3 - 3 * t2 + 1) * a[k] + (t3 - 2 * t2 + t) * h * m0 + (-2 * t3 + 3 * t2) * b[k] + (t3 - t2) * h * m1
  }
  return [hermite(1), hermite(2), hermite(3)]
}

function round(s: [number, number, number, number], z: number, end: number, from: number): [number, number, number] {
  const k = Math.sqrt(Math.max(0, 1 - ((z - from) / (end - from)) ** 2))
  return [s[1] * k, s[2] * k, s[3]]
}

function sectionAt(z: number): [number, number, number] {
  const f = (Math.min(NOSE, Math.max(TAIL, z)) - TAIL) / STEP
  const i = Math.min(TABLE.length - 2, Math.floor(f))
  const k = f - i
  const [a, b] = [TABLE[i], TABLE[i + 1]]
  return [mix(a[0], b[0], k), mix(a[1], b[1], k), mix(a[2], b[2], k)]
}

const capsule = (x: number, y: number, z: number, a: number[], b: number[], r: number) => {
  const [bx, by, bz] = [b[0] - a[0], b[1] - a[1], b[2] - a[2]]
  const k = Math.min(1, Math.max(0, ((x - a[0]) * bx + (y - a[1]) * by + (z - a[2]) * bz) / (bx * bx + by * by + bz * bz)))
  return Math.hypot(x - a[0] - bx * k, y - a[1] - by * k, z - a[2] - bz * k) - r
}

/** Polynomial smooth minimum: the join between two shapes has no seam */
const smin = (a: number, b: number, k: number) => {
  const h = Math.max(k - Math.abs(a - b), 0) / k
  return Math.min(a, b) - h * h * k * 0.25
}

/** Knobs on the head: where they sit across the top and along the jaw */
const KNOBS: [number, number, number][] = [[0, 5.9, 0.07], [0, 5.3, 0.1], [0, 4.7, 0.12], [0, 4.1, 0.14], [0.45, 5.5, 0.1], [-0.45, 5.4, 0.1], [0.55, 4.6, 0.12], [-0.6, 4.7, 0.12], [0.85, 5.2, 0.14], [-0.85, 5.1, 0.14], [0.4, 3.6, 0.1], [-0.4, 3.7, 0.1]]

/** How far the underside is folded into throat pleats, 0 none, 1 deep */
function pleats(x: number, y: number, z: number, rx: number, ry: number, cy: number): number {
  const down = -(y - cy) / ry
  if (down < 0.15 || z < 0.4 || z > 5.8) return 0
  const along = ss(0.4, 1.4, z) * ss(5.8, 5.0, z)
  return along * ss(0.15, 0.6, down) * (0.5 - 0.5 * Math.cos(Math.atan2(x / rx, down) * 26))
}

/** Distance to the skin: negative inside */
export function whaleField(x: number, y: number, z: number): number {
  const [rx, ry, cy] = sectionAt(z)
  const [qx, qy] = [x / Math.max(rx, 0.02), (y - cy) / Math.max(ry, 0.02)]
  let d = (Math.hypot(qx, qy) - 1) * Math.min(Math.max(rx, 0.05), Math.max(ry, 0.05))
  d += 0.06 * pleats(x, y, z, Math.max(rx, 0.02), Math.max(ry, 0.02), cy)
  if (z > 2.4 && Math.abs(qx) > 0.55) d += 0.035 * Math.exp(-(((y - cy + ry * 0.38) / 0.07) ** 2)) * ss(0.55, 0.85, Math.abs(qx)) * ss(2.4, 3.4, z)
  // Dorsal hump and the knuckled ridge behind it
  d = smin(d, Math.hypot((x / 0.3) * 0.5, (y - 1.1) / 0.55, (z + 2.5) / 1.1) - 0.5, 0.45)
  d = smin(d, capsule(x, y, z, [0, 0.95, -3.2], [0, 0.45, -5.2], 0.09), 0.25)
  if (z > 3.3) for (const [kx, kz, r] of KNOBS) d = smin(d, Math.hypot(x - kx, y - (sectionAt(kz)[2] + sectionAt(kz)[1] * 0.96), z - kz) - r, 0.12)
  return d
}

const BODY = {
  back: new THREE.Color('#2a3a4a'), side: new THREE.Color('#41586d'), belly: new THREE.Color('#9aa7b1'), pale: new THREE.Color('#d6dde1'),
}
const TINT = new THREE.Color()

/** Dark slate back, paler flanks, a white throat in pleats, pale barnacles on the head */
function skinColor(x: number, y: number, z: number): THREE.Color {
  const [rx, ry, cy] = sectionAt(z)
  const down = -(y - cy) / Math.max(ry, 0.05)
  const mottle = noise2(x * 1.6 + 9, z * 1.3) - 0.5
  TINT.copy(BODY.back).lerp(BODY.side, ss(-0.3, 0.55, down) * 0.8 + mottle * 0.25)
  const white = ss(0.5, 0.95, down + mottle * 0.4) * ss(-3.8, 0.5, z)
  TINT.lerp(BODY.belly, white)
  if (down > 0.4) TINT.multiplyScalar(0.8 + 0.2 * (0.5 + 0.5 * Math.cos(Math.atan2(x / Math.max(rx, 0.02), down) * 26)))
  if (z > 3.6 && down < 0.2) TINT.lerp(BODY.pale, ss(0.62, 0.7, noise2(x * 5, z * 5)) * 0.6)
  if (z < -4.6) TINT.lerp(BODY.belly, ss(0.2, 0.6, down) * 0.4)
  // Old rake marks from other whales' teeth, long pale lines, and barnacles round the hump and on the back of the head
  const rake = ss(0.8, 0.86, noise2(x * 2.4 + z * 0.3 + 31, z * 0.4 + 7)) * (1 - ss(0.3, 0.8, down))
  TINT.lerp(BODY.pale, rake * 0.45)
  const crust = ss(0.76, 0.8, noise2(x * 5 + 3, z * 5 + 11)) * ss(-4.2, -3.4, z) * ss(-0.6, -1.4, z) * (1 - ss(0.2, 0.6, down))
  TINT.lerp(BODY.pale, crust * 0.7)
  return TINT
}

/** Colours the body from where each vertex sits */
function paint(g: THREE.BufferGeometry) {
  const p = g.attributes.position
  const rgb = new Float32Array(p.count * 3)
  for (let i = 0; i < p.count; i++) skinColor(p.getX(i), p.getY(i), p.getZ(i)).toArray(rgb, i * 3)
  g.setAttribute('color', new THREE.BufferAttribute(rgb, 3))
  return g
}

/** Which flipper moves this vertex, and to which side: 0 for nothing */
function carries(g: THREE.BufferGeometry, side: number) {
  g.setAttribute('aFlip', new THREE.BufferAttribute(new Float32Array(g.attributes.position.count).fill(side), 1))
  return g
}

type Planform = (u: number) => { lead: number; trail: number; thick: number; lift: number }

/** A thin lens-section blade: `across` stations along the span, `along` from front edge to back edge */
function blade(span: [number, number], plan: Planform, tone: (top: boolean, u: number, v: number) => THREE.Color, flip: boolean, across = 40, along = 9) {
  const [positions, colors, index]: [number[], number[], number[]] = [[], [], []]
  for (const top of [true, false]) {
    for (let i = 0; i <= across; i++) {
      const u = mix(span[0], span[1], i / across)
      const { lead, trail, thick, lift } = plan(u)
      for (let j = 0; j <= along; j++) {
        const v = j / along
        const lens = Math.sin(Math.PI * v) ** 0.7
        positions.push(u, lift + (top ? 1 : -1) * thick * lens, mix(lead, trail, v))
        tone(top, u, v).toArray(colors, colors.length)
      }
    }
  }
  const row = along + 1
  const sheet = (top: boolean) => (top ? 0 : (across + 1) * row)
  for (const top of [true, false]) {
    for (let i = 0; i < across; i++) {
      for (let j = 0; j < along; j++) {
        const a = sheet(top) + i * row + j
        const [b, c, d] = [a + 1, a + row, a + row + 1]
        const up = top !== flip
        index.push(...(up ? [a, c, b, b, c, d] : [a, b, c, b, d, c]))
      }
    }
  }
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3))
  g.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3))
  g.setIndex(index)
  g.computeVertexNormals()
  return g
}

const PALE = new THREE.Color('#c4ced5')
const WHITE = new THREE.Color('#b3bec6')
const INK = new THREE.Color('#1c2631')
const SLATE = new THREE.Color('#26323e')
const C = new THREE.Color()

/** Where the flipper joins the body: the shader swings it about here */
export const SHOULDER = new THREE.Vector3(1.15, -0.95, 1.5)
const FLIPPER_LENGTH = 4.8

/** Long, narrow, pale along its edges, knobbed along the front */
function flipper(side: 1 | -1): THREE.BufferGeometry {
  const plan: Planform = (u) => {
    const s = u / FLIPPER_LENGTH
    const round = Math.sqrt(Math.max(0, 1 - s ** 7))
    const c = (0.34 + 0.62 * Math.sin(Math.PI * Math.min(1, s * 0.85 + 0.05)) ** 0.9) * round
    const lead = c * 0.38 + 0.045 * Math.sin(u * 7.5) * ss(0.05, 0.3, s)
    return { lead, trail: lead - c, thick: 0.17 * (1 - 0.6 * s) * round + 0.01, lift: 0 }
  }
  const tone = (top: boolean, u: number, v: number) => {
    if (!top) return C.copy(WHITE).lerp(PALE, ss(0.85, 1, v) * 0.4)
    const edge = Math.max(ss(0.78, 1, v), ss(0.88, 1, u / FLIPPER_LENGTH), ss(0.22, 0, v))
    return C.copy(INK).lerp(SLATE, noise2(u * 2, v * 3)).lerp(PALE, edge)
  }
  const g = blade([0, FLIPPER_LENGTH], plan, tone, side < 0, 40)
  // Out and down from the shoulder, swept back, then mirrored
  const m = new THREE.Matrix4().makeRotationZ(-0.62).premultiply(new THREE.Matrix4().makeRotationY(0.25))
  g.applyMatrix4(m)
  g.applyMatrix4(new THREE.Matrix4().makeScale(side, 1, 1).setPosition(side * SHOULDER.x, SHOULDER.y, SHOULDER.z))
  g.computeVertexNormals()
  return g
}

/** Broad flukes, notched in the middle and cut like a saw along the back edge, white underneath */
function flukes(): THREE.BufferGeometry {
  const half = 2.35
  const plan: Planform = (u) => {
    const s = Math.abs(u) / half
    const lead = -5.25 - 0.95 * s ** 1.4
    const notch = 0.28 * Math.exp(-((s / 0.07) ** 2))
    const teeth = 0.15 * Math.abs(Math.sin(Math.PI * s * 7.5)) ** 0.7 * ss(0.1, 0.22, s) * (1 - 0.5 * s)
    const chord = (0.2 + 1.05 * (1 - s ** 1.8) ** 0.6) - notch
    return { lead, trail: lead - chord - teeth, thick: 0.15 * (1 - s * s) + 0.012, lift: 0.28 * s * s }
  }
  const tone = (top: boolean, u: number, v: number) => {
    if (top) return C.copy(INK).lerp(SLATE, noise2(u, v * 3)).lerp(PALE, ss(0.9, 1, v) * 0.35)
    const patch = ss(0.42, 0.58, noise2(u * 1.1 + 4, v * 2.4))
    return C.copy(WHITE).lerp(INK, patch * 0.7 * ss(0.15, 0.5, v))
  }
  return blade([-half, half], plan, tone, false, 96)
}

/** Whole whale as one geometry: body, flippers and flukes, each vertex carrying its colour and which flipper moves it */
export function buildWhale(cell = 0.16): THREE.BufferGeometry {
  const body = skin(whaleField, { min: [-2.3, -2.3, -6.1], max: [2.3, 2.6, 6.8] }, cell)
  return mergeGeometries([carries(paint(body), 0), carries(flipper(1), 1), carries(flipper(-1), -1), carries(flukes(), 0)])
}

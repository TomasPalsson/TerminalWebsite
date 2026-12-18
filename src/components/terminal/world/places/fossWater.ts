import * as THREE from 'three'
import { WIND } from '../heath'
import { SEA_LEVEL, groundAt } from '../terrain'
import { worldUniforms } from '../worldUniforms'
import { BROOK, FALL, OUTFLOW, POOL, WATER, along as onLine, fallAt, topAt, type Spot } from './fossLayout'
import { FRAG, VERT } from './fossWaterShader'
import { fogUniforms } from './springWater'

/**
 * All the waterfall's live water as one sheet and one shader (fossWaterShader.ts): the brook down the hill and
 * over the lava, the fall itself (a body of water, a veil thrown before it and one behind, and a strand either
 * side that has parted from it), the boil where it strikes, the pool it has dug, and the strands that run from
 * that to the sea. Every corner knows how far across the flow it is, how many seconds downstream of the lip, which
 * kind of water it belongs to and which skin of the fall (`aFlow`); the shader slides its streaks along by the
 * clock, so the water falls as fast as water does, leans it on the wind, and freezes the edges of what runs.
 */

export const [RUN, CURTAIN, STILL, BOIL] = [0, 1, 2, 3]
type Knot = { at: [number, number, number]; half: number; along: number }
type Sheet = { pos: number[]; flow: number[]; index: number[] }
/** The skins of the fall: how far before the body each is thrown (metres, and more as it falls), how wide against the lip, and where across it hangs */
const SKINS = [
  { fore: 0, wide: 0.94, off: 0 },
  { fore: 0.14, wide: 1.06, off: 0 },
  { fore: -0.12, wide: 0.8, off: 0 },
  { fore: 0.04, wide: 0.13, off: -1.22 },
  { fore: 0.07, wide: 0.1, off: 1.27 },
] as const

/** A strip `across` quads wide along these knots, laid flat across the flow; a fall's is bowed, thickest in the middle */
function strip(to: Sheet, knots: Knot[], kind: number, across = 4, skin = 0): void {
  const base = to.pos.length / 3
  knots.forEach((knot, n) => {
    const [a, b] = [knots[Math.max(0, n - 1)].at, knots[Math.min(knots.length - 1, n + 1)].at]
    const long = Math.hypot(b[0] - a[0], b[2] - a[2])
    // Falling water has no course on the map: it is as wide as the lip it left
    const [sx, sz] = kind === CURTAIN || long < 1e-4 ? [1, 0] : [-(b[2] - a[2]) / long, (b[0] - a[0]) / long]
    for (let k = 0; k <= across; k++) {
      const side = (k / across) * 2 - 1
      const bow = kind === CURTAIN ? -0.16 * (1 - side * side) * knot.half : 0
      to.pos.push(knot.at[0] + sx * side * knot.half, knot.at[1], knot.at[2] + sz * side * knot.half + bow)
      to.flow.push(side, knot.along, kind, skin)
    }
  })
  for (let n = 0; n + 1 < knots.length; n++) {
    for (let k = 0; k < across; k++) {
      const a = base + n * (across + 1) + k
      to.index.push(a, a + across + 1, a + 1, a + 1, a + across + 1, a + across + 2)
    }
  }
}

/**
 * A course as knots every half metre or so along the smooth line through `points`: `height` says how high the
 * water may lie at a spot (it never runs uphill, whatever that says), `end` when (seconds from the lip) its last
 * knot is.
 */
export function course(points: [number, number, number][], height: (x: number, z: number) => number, speed: number, end: number): Knot[] {
  const line = points.map(([x, z]): Spot => [x, z])
  const count = Math.max(2, Math.ceil(points.reduce((sum, p, n) => sum + (n ? Math.hypot(p[0] - points[n - 1][0], p[1] - points[n - 1][1]) : 0), 0) / 0.5))
  let [long, level] = [0, Infinity]
  const knots = Array.from({ length: count + 1 }, (_, k): Knot => {
    const share = k / count
    const [x, z] = onLine(line, share)
    const before = onLine(line, Math.max(0, share - 1 / count))
    long += Math.hypot(x - before[0], z - before[1])
    level = Math.min(level, height(x, z))
    const at = Math.min(points.length - 1.001, share * (points.length - 1))
    const half = points[Math.floor(at)][2] + (points[Math.floor(at) + 1][2] - points[Math.floor(at)][2]) * (at % 1)
    return { at: [x, level, z], half, along: long }
  })
  return knots.map((knot) => ({ ...knot, along: end - (long - knot.along) / speed }))
}

/** One skin of the fall */
function curtain(skin: number): Knot[] {
  const { fore, wide, off } = SKINS[skin]
  return Array.from({ length: 25 }, (_, n) => {
    const t = (n / 24) * (FALL + 0.04)
    const [x, y, z] = fallAt(t, off)
    return { at: [x, y + 0.02, z - fore * (0.6 + 1.2 * t)], half: WATER.half * (1 + 0.16 * t) * wide, along: t }
  })
}

/** A round sheet of rings. `lift` raises ring `r` (0 the middle, 1 the rim); `aFlow` = [how far to the rim, the angle, `kind`, 0] */
function disc(to: Sheet, kind: number, [x, y, z]: [number, number, number], reach: number, rings: number, sides: number, lift: (r: number) => number): void {
  const base = to.pos.length / 3
  for (let r = 0; r <= rings; r++) {
    for (let s = 0; s <= sides; s++) {
      const a = (s / sides) * Math.PI * 2
      to.pos.push(x + Math.cos(a) * reach * (r / rings), y + lift(r / rings), z + Math.sin(a) * reach * (r / rings))
      to.flow.push(r / rings, a, kind, 0)
    }
  }
  for (let r = 0; r < rings; r++) {
    for (let s = 0; s < sides; s++) {
      const a = base + r * (sides + 1) + s
      to.index.push(a, a + 1, a + sides + 1, a + 1, a + sides + 2, a + sides + 1)
    }
  }
}

/** Where the fall strikes the pool */
const STRIKE = fallAt(FALL, 0)
/** The same, for whoever needs to know where the spray is */
export const STRUCK = { x: STRIKE[0], y: POOL.y, z: STRIKE[2] } as const
/** The boil: how far it reaches round the strike, and how high the water is heaped there */
export const HEAP = { r: 1.25, tall: 0.42 } as const

export function waterGeometry(): THREE.BufferGeometry {
  const sheet: Sheet = { pos: [], flow: [], index: [] }
  strip(sheet, course(BROOK, (x, z) => topAt(x, z) + 0.12, WATER.run, 0), RUN)
  SKINS.forEach((skin, n) => strip(sheet, curtain(n), CURTAIN, skin.off ? 2 : 6, n))
  // The pool's last ring is the edge of its ice turned down into the snow, so that the sheet never ends in the air
  disc(sheet, STILL, [POOL.x, POOL.y, POOL.z], POOL.r + 0.12, 9, 36, (r) => (r > 0.95 ? -0.45 : 0))
  disc(sheet, BOIL, [STRUCK.x, POOL.y + 0.02, STRUCK.z], HEAP.r, 6, 18, (r) => HEAP.tall * (1 - r * r))
  for (const strand of OUTFLOW) strip(sheet, course(strand, (x, z) => Math.max(SEA_LEVEL + 0.03, Math.min(POOL.y, groundAt(x, z) + 0.08)), 1.2, FALL + 6), RUN, 3)
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(sheet.pos, 3))
  g.setAttribute('aFlow', new THREE.Float32BufferAttribute(sheet.flow, 4))
  g.setIndex(sheet.index)
  g.computeBoundingSphere()
  return g
}

export function waterMaterial(): THREE.ShaderMaterial {
  const uniforms = {
    uTime: worldUniforms.uTime,
    uThrift: worldUniforms.uThrift,
    uTint: worldUniforms.uAuroraTint,
    uActivity: worldUniforms.uActivity,
    uBlow: worldUniforms.uWind,
    uWindWay: { value: new THREE.Vector2(WIND[0], WIND[1]) },
    uStrike: { value: new THREE.Vector2(STRUCK.x, STRUCK.z) },
    uPool: { value: new THREE.Vector4(POOL.x, POOL.z, OUTFLOW[0][0][0] - POOL.x, OUTFLOW[0][0][1] - POOL.z) },
    ...fogUniforms(),
  }
  return new THREE.ShaderMaterial({ vertexShader: VERT, fragmentShader: FRAG, uniforms, transparent: true, depthWrite: false, side: THREE.DoubleSide, fog: true })
}

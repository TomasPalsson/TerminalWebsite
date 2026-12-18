import * as THREE from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { box, lathe, rod, type Part } from '../../room/geometry'
import { seededRandom } from '../../random'
import { made } from './farmSurface'
import { SNOW, lumpy } from './springGeo'
import { SCREEN, candleStones, facing, polar, ringStones, type Stone } from './springShape'
import { glowing, kind } from './stoneSurface'

/** Moves parts built round the origin, facing +z, to a spot and a yaw (parts here are only ever turned about y) */
export function placed(parts: Part[], [ox, oy, oz]: [number, number, number], yaw: number): Part[] {
  const [c, s] = [Math.cos(yaw), Math.sin(yaw)]
  return parts.map(({ at = [0, 0, 0], turn = [0, 0, 0], ...rest }) => ({
    ...rest,
    at: [ox + at[0] * c + at[2] * s, oy + at[1], oz - at[0] * s + at[2] * c],
    turn: [turn[0], turn[1] + yaw, turn[2]],
  }))
}

const WOODS = ['#54402f', '#5e4836', '#4a3829', '#684f3a', '#44342a']

/** One folding panel of upright worn planks, with a rail across and a cap of snow */
function panel(seed: number, w: number, h: number): Part[] {
  const random = seededRandom(seed)
  const planks = 8
  const pw = w / planks
  const parts: Part[] = []
  for (let i = 0; i < planks; i++) {
    const ph = h - random() * 0.07
    parts.push({ shape: box(pw - 0.012, ph, 0.035, 0.004), color: WOODS[Math.floor(random() * WOODS.length)], at: [-w / 2 + pw * (i + 0.5), ph / 2 + 0.06, 0], turn: [0, 0, (random() - 0.5) * 0.015] })
  }
  for (const y of [0.35, h - 0.25]) parts.push({ shape: box(w, 0.07, 0.03, 0), color: '#2a2019', at: [0, y, -0.03] })
  parts.push({ shape: lumpy(seed, w * 0.47, 0.035, 0.045), color: SNOW, at: [0, h + 0.05, 0.002] })
  // A post at each edge, taller than the planks, wearing a cap of snow
  for (const side of [-1, 1]) {
    const top = h + 0.14 + random() * 0.05
    parts.push({ shape: rod(0.035, top, 10, 0.032), color: '#2e2219', at: [(side * w) / 2, top / 2 + 0.04, -0.005] })
    parts.push({ shape: lumpy(seed + side, 0.045, 0.03, 0.045), color: SNOW, at: [(side * w) / 2, top + 0.06, -0.005] })
  }
  return parts
}

/** Robe on a peg: wine red, a pale collar, sleeves hanging a little apart */
function robe(): Part[] {
  return kind('cloth', [
    { shape: box(0.38, 0.95, 0.075, 0.02), color: '#b0364a', at: [0, -0.5, 0.02] },
    { shape: box(0.1, 0.8, 0.02, 0.004), color: '#e3dccd', at: [0.05, -0.45, 0.065] },
    { shape: box(0.1, 0.8, 0.02, 0.004), color: '#e3dccd', at: [-0.05, -0.45, 0.065], turn: [0, 0, -0.1] },
    { shape: box(0.13, 0.62, 0.08, 0.02), color: '#9a2d40', at: [0.24, -0.4, 0.03], turn: [0, 0, 0.14] },
    { shape: box(0.13, 0.62, 0.08, 0.02), color: '#9a2d40', at: [-0.24, -0.4, 0.03], turn: [0, 0, -0.1] },
    { shape: box(0.4, 0.05, 0.085, 0.02), color: '#7a2233', at: [0, -0.58, 0.025] },
    { shape: lumpy(4, 0.15, 0.1, 0.1), color: '#b84457', at: [0, -0.04, -0.01] },
  ])
}

/** Towel over a peg with two stripes */
const towel = (color: string, stripe: string, len: number, tilt: number): Part[] =>
  kind('cloth', [
    { shape: box(0.3, len, 0.05, 0.02), color, at: [0, -len / 2 - 0.02, 0.025], turn: [0, 0, tilt] },
    { shape: box(0.31, 0.035, 0.055, 0), color: stripe, at: [Math.sin(tilt) * 0.1, -len + 0.13, 0.026], turn: [0, 0, tilt] },
    { shape: box(0.31, 0.035, 0.055, 0), color: stripe, at: [Math.sin(tilt) * 0.1, -len + 0.2, 0.026], turn: [0, 0, tilt] },
  ])

/** The wooden changing screen: three panels bent into an arc, pegs on the middle one, robe and towels hanging */
export function screenParts(): Part[] {
  const [w, h] = [0.64, 1.75]
  const at = polar(SCREEN, 3.85)
  const yaw = facing(SCREEN)
  const parts: Part[] = []
  const spread = 0.8
  for (let i = -1; i <= 1; i++) {
    // The wings fold towards the pool, so the screen cups whoever stands before it
    const hinge = Math.sign(i) * (w / 2 + (w / 2) * Math.cos(spread))
    parts.push(...placed(panel(11 + i, w, h), [hinge, 0, Math.abs(i) * (w / 2) * Math.sin(spread)], -i * spread))
  }
  const rail: Part[] = [{ shape: box(0.62, 0.05, 0.05, 0.004), color: '#2a2019', at: [0, 1.45, 0.045] }]
  ;[-0.22, -0.07, 0.08, 0.23].forEach((x) => rail.push({ shape: rod(0.014, 0.1, 8, 0.011), color: '#5a4636', at: [x, 1.45, 0.1], turn: [Math.PI / 2, 0, 0] }))
  const hung: Part[] = [
    ...placed(robe(), [-0.22, 1.43, 0.12], 0.0),
    ...placed(towel('#d6e4e6', '#3f8c96', 0.55, 0.03), [-0.07, 1.43, 0.12], 0),
    ...placed(towel('#3b8a99', '#efe6d2', 0.62, -0.04), [0.08, 1.43, 0.14], 0),
  ]
  return placed([...parts, ...rail, ...hung], [at[0], 0, at[1]], yaw)
}

/** Slats on two runners, laid before the screen to stand on out of the snow */
function duckboard(): Part[] {
  const [x, z] = polar(SCREEN, 3.25)
  const slats: Part[] = [0, 1, 2, 3, 4, 5].map((i) => ({ shape: box(0.8, 0.022, 0.085, 0.004), color: WOODS[(i * 3) % WOODS.length], at: [0, 0.075, -0.26 + i * 0.105], turn: [0, (i % 3) * 0.012, 0] }))
  const runners: Part[] = [-0.3, 0.3].map((dx) => ({ shape: box(0.05, 0.05, 0.62, 0.004), color: '#2a2019', at: [dx, 0.04, 0] }))
  return placed([...slats, ...runners], [x, 0.03, z], facing(SCREEN))
}

/** Bench with a folded towel and a thermos, bucket with its ladle, slippers left by the steps */
export function sundryParts(): Part[] {
  const [bx, bz] = polar(0.5, 3.7)
  const bench: Part[] = [
    { shape: box(1.15, 0.06, 0.34, 0.004), color: '#4a382c', at: [0, 0.43, 0] },
    { shape: box(0.07, 0.42, 0.28, 0.004), color: '#352820', at: [-0.45, 0.21, 0] },
    { shape: box(0.07, 0.42, 0.28, 0.004), color: '#352820', at: [0.45, 0.21, 0] },
    { shape: lumpy(3, 0.5, 0.04, 0.14), color: SNOW, at: [0.25, 0.47, 0] },
    kind('cloth', { shape: box(0.3, 0.07, 0.22, 0.004), color: '#b9632f', at: [-0.3, 0.495, 0.02], turn: [0, 0.2, 0] }),
    made('smooth', { shape: rod(0.035, 0.2, 14, 0.035), color: '#8a98a3', at: [-0.02, 0.56, 0.02] }),
  ]
  const [kx, kz] = polar(2.0, 3.4)
  const bucket: Part[] = [
    { shape: lathe([[0, 0], [0.15, 0], [0.18, 0.05], [0.2, 0.26], [0.175, 0.26], [0.16, 0.07], [0, 0.07]], 18), color: '#4a382c', at: [0, 0, 0] },
    { shape: rod(0.012, 0.42, 8), color: '#7a6a5a', at: [0.09, 0.33, 0.05], turn: [0.2, 0, -0.9] },
    { shape: lumpy(8, 0.2, 0.025, 0.2), color: SNOW, at: [0, 0.29, 0] },
  ]
  const slip = (x: number, z: number, t: number): Part => kind('cloth', { shape: lumpy(t, 0.07, 0.03, 0.15), color: '#a63a45', at: [x, 0.06, z], turn: [0, t, 0] })
  const [sx, sz] = polar(2.95, 3.35)
  return [...placed(bench, [bx, 0, bz], facing(0.5)), ...placed(bucket, [kx, 0, kz], 0), slip(sx, sz, 0.3), slip(sx + 0.17, sz + 0.05, 0.5), ...duckboard()]
}

const CANDLE = ['#efe3c4', '#e7d9b3', '#f4ead2']

export type Candle = { x: number; y: number; z: number; h: number }

/** Where the candles stand: on the tops of a few ring stones */
export function candlesOn(stones: Stone[] = ringStones()): Candle[] {
  const random = seededRandom(9)
  return candleStones(stones).map((s) => {
    const a = random() * 6.28
    return { x: s.x + Math.cos(a) * s.sx * 0.2, z: s.z + Math.sin(a) * s.sz * 0.2, y: s.y + s.sy * 0.92, h: 0.07 + random() * 0.09 }
  })
}

/** Wax lets a little of its flame through. Each candle goes a hand down into its stone, so none stands in the air on a rock that is not round */
export const candleParts = (candles: Candle[]): Part[] =>
  glowing(
    1.6,
    candles.map((c, i): Part => made('plain', { shape: rod(0.034, c.h + 0.11, 10, 0.024), color: CANDLE[i % 3], at: [c.x, c.y + c.h / 2 - 0.065, c.z] }))
  )

const FLAME = lathe([[0, 0], [0.011, 0.012], [0.013, 0.03], [0.008, 0.052], [0, 0.078]], 8)

/** Flames as one geometry; `aH` is how far up a flame each vertex is, `aSeed` tells the candles apart */
export function flameGeometry(candles: Candle[]): THREE.BufferGeometry {
  const parts = candles.map((c) => {
    const g = FLAME.clone().toNonIndexed()
    g.translate(c.x, c.y + c.h - 0.005, c.z)
    return g
  })
  parts.forEach((g) => {
    ;['uv', 'normal'].forEach((n) => g.deleteAttribute(n))
  })
  const merged = mergeGeometries(parts)
  const per = merged.attributes.position.count / candles.length
  const [seed, height] = [new Float32Array(merged.attributes.position.count), new Float32Array(merged.attributes.position.count)]
  for (let i = 0; i < seed.length; i++) {
    const c = candles[Math.floor(i / per)]
    seed[i] = Math.floor(i / per) + 1
    height[i] = (merged.attributes.position.getY(i) - (c.y + c.h - 0.005)) / 0.078
  }
  merged.setAttribute('aSeed', new THREE.BufferAttribute(seed, 1))
  merged.setAttribute('aH', new THREE.BufferAttribute(height, 1))
  return merged
}

/** A rubber duck about 22 cm long, facing +x */
export function duckParts(): Part[] {
  // Warmer than it looks: the teal light pulls yellow towards lime
  const Y = '#ffa808'
  return [
    { shape: lumpy(1, 0.12, 0.075, 0.085), color: Y, at: [0, 0.055, 0] },
    { shape: lumpy(2, 0.06, 0.05, 0.05), color: Y, at: [0.085, 0.145, 0] },
    { shape: lumpy(3, 0.04, 0.012, 0.03), color: '#ff5416', at: [0.15, 0.135, 0] },
    { shape: lumpy(4, 0.05, 0.04, 0.025), color: '#f09400', at: [-0.12, 0.1, 0], turn: [0, 0, 0.6] },
    { shape: lumpy(5, 0.07, 0.03, 0.02), color: '#e38800', at: [-0.005, 0.07, 0.075], turn: [0.3, 0, 0] },
    { shape: lumpy(6, 0.07, 0.03, 0.02), color: '#e38800', at: [-0.005, 0.07, -0.075], turn: [-0.3, 0, 0] },
    { shape: lumpy(7, 0.011, 0.011, 0.011), color: '#0c0c0e', at: [0.115, 0.17, 0.035] },
    { shape: lumpy(8, 0.011, 0.011, 0.011), color: '#0c0c0e', at: [0.115, 0.17, -0.035] },
  ]
}

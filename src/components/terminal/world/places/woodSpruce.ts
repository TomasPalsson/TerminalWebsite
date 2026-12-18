import type * as THREE from 'three'
import { seededRandom } from '../../random'
import { MeshBuilder, lerp, mixRgb, revolve, rgb, softenFoliage, sweep, type V3 } from './woodMesh'
import { HALVES, halfRect } from './woodNeedles'
import { addSpray, mound } from './woodSpray'

/** Spruces are modelled this tall; the instances stretch them to 4..11 m */
export const SPRUCE_H = 8

export type SpruceShape = {
  whorls: number
  /** Height of the lowest whorl */
  skirt: number
  /** Widest reach of a bough */
  reach: number
  /** Boughs in the lowest and the highest whorl */
  per: [number, number]
  droop: number
  snow: number
  /** How far the top is blown over, and towards where */
  lean: number
  leanDir: number
  /** Boughs on the lee side are longer by this fraction */
  asym: number
}

export const SPRUCE_SHAPES: SpruceShape[] = [
  { whorls: 12, skirt: 0.8, reach: 2.5, per: [7, 3], droop: 0.6, snow: 1, lean: 0.1, leanDir: 0.4, asym: 0.05 },
  { whorls: 13, skirt: 1.3, reach: 1.85, per: [7, 3], droop: 0.75, snow: 0.85, lean: 0.25, leanDir: 2.2, asym: 0.1 },
  { whorls: 11, skirt: 1.6, reach: 2.4, per: [7, 3], droop: 0.5, snow: 0.95, lean: 0.9, leanDir: 4.0, asym: 0.4 },
]

const axisAt = (shape: SpruceShape, y: number): [number, number] => {
  const k = (y / SPRUCE_H) ** 2 * shape.lean
  return [Math.cos(shape.leanDir) * k, Math.sin(shape.leanDir) * k]
}

const BARK = rgb('#5d4635')
const BARK_LIGHT = rgb('#86705a')
const CORE = rgb('#0f2a1b')
const MIDCORE = rgb('#16402a')

/** A drooping skirt of inner foliage under each whorl, made of fronds fanned round the trunk, so the crown is a mass with a ragged edge and not a pole with shelves */
function skirt(b: MeshBuilder, shape: SpruceShape, i: number, random: () => number) {
  const u = i / (shape.whorls - 1)
  const y = lerp(shape.skirt, SPRUCE_H - 0.5, u ** 0.9)
  const reach = (shape.reach * (1 - u) ** 0.8 + 0.2) * 0.95
  const phase = random() * 6.28
  const sectors = 8
  const [ax, az] = axisAt(shape, y)
  const { u0, u1, stem, edge } = halfRect(Math.floor(random() * HALVES))
  const at = (k: number, r: number, dy: number) => {
    const a = phase + (k / sectors) * Math.PI * 2
    return [ax + Math.cos(a) * r, y + dy, az + Math.sin(a) * r] as V3
  }
  // Greyer than the boughs, which is how the shader knows to lay no snow here (see woodShader)
  const dark: V3 = [0.45, 0.47, 0.45]
  const lit: V3 = [0.85, 0.88, 0.85]
  for (let k = 0; k < sectors; k++) {
    const wob = lerp(0.8, 1.15, random())
    const drop = 0.7 * lerp(1, 0.45, u) * lerp(0.8, 1.2, random())
    // Neighbours meet stem to stem and tips to tips, so no stem ends in a straight cut
    const [v0, v1] = k % 2 ? [edge, stem] : [stem, edge]
    const q = [
      b.vert(at(k, reach * wob, -drop), lit, undefined, [u1, v0]),
      b.vert(at(k + 1, reach * wob, -drop), lit, undefined, [u1, v1]),
      b.vert(at(k + 1, reach * 0.12, 0.2), dark, undefined, [u0, v1]),
      b.vert(at(k, reach * 0.12, 0.2), dark, undefined, [u0, v0]),
    ]
    b.quad(q[0], q[3], q[2], q[1])
  }
}

function trunk(b: MeshBuilder, shape: SpruceShape, random: () => number) {
  const ys = [-0.3, 0, 0.5, 1.5, 3, 5, 6.8, SPRUCE_H]
  const pts = ys.map((y): V3 => [axisAt(shape, y)[0], y, axisAt(shape, y)[1]])
  const radii = ys.map((y) => lerp(0.15, 0.012, Math.max(0, y / SPRUCE_H) ** 0.55) * (y < 0.4 ? 1.3 : 1))
  const tones = Array.from({ length: 80 }, () => random())
  sweep(b, pts, radii, 8, (i, k) => mixRgb(BARK, BARK_LIGHT, tones[(i * 8 + k) % 80] * 0.8))
  mound(b, [0, -0.05, 0], 0.55, 0.24, 0.25, random() * 9)
}

/** A dark, dense heart so the gaps between boughs read as shadow, not as daylight through a skeleton */
function core(b: MeshBuilder, shape: SpruceShape) {
  const ys = [shape.skirt, shape.skirt + (SPRUCE_H - shape.skirt) * 0.35, shape.skirt + (SPRUCE_H - shape.skirt) * 0.7, SPRUCE_H - 0.4]
  const pts = ys.map((y): V3 => [axisAt(shape, y)[0], y, axisAt(shape, y)[1]])
  sweep(b, pts, [shape.reach * 0.32, shape.reach * 0.25, shape.reach * 0.14, 0.02], 8, (ring) => (ring === 0 ? CORE : MIDCORE))
}

function whorl(b: MeshBuilder, shape: SpruceShape, i: number, random: () => number) {
  const u = i / (shape.whorls - 1)
  const y = lerp(shape.skirt, SPRUCE_H - 0.5, u ** 0.9)
  const reach = shape.reach * (1 - u) ** 0.8 + 0.2
  const count = Math.round(lerp(shape.per[0], shape.per[1], u))
  const turn = random() * Math.PI * 2
  for (let j = 0; j < count; j++) {
    const azimuth = turn + ((j + (random() - 0.5) * 0.6) / count) * Math.PI * 2
    const length = reach * (1 + shape.asym * Math.cos(azimuth - shape.leanDir)) * lerp(0.66, 1.15, random())
    // Loaded with snow the lower boughs leave the trunk already sloping down; only the young ones at the top still reach up
    // Every other bough of a whorl is held a little higher, so the tiers show as layers and not as one cone
    const rise = lerp(-0.12, 1.3, u ** 2.4) + (random() - 0.5) * 0.24 + (j % 2) * 0.2 * (1 - u)
    const yy = y + (random() - 0.5) * 0.3
    // The lowest boughs hang to just above the snow rather than going under it
    const droop = Math.min(lerp(shape.droop, 0.12, u ** 1.5), rise + (yy - 0.3) / length) * lerp(0.85, 1.1, random())
    const [ax, az] = axisAt(shape, yy)
    const bough = { at: [ax, yy, az] as V3, azimuth, length, width: 0.36 * length, rise, droop, roll: (random() - 0.5) * 0.7, snow: random() < lerp(0.7, 0.3, u) ? shape.snow * lerp(1, 0.55, u) : 0, shade: lerp(0.85, 1.15, random()) }
    addSpray(b, bough, random)
    // A second, bare bough under it, so green shows below the snow
    for (let k = 0; k < 2; k++)
      if (random() < 0.2 - 0.1 * k) addSpray(b, { ...bough, at: [ax, yy - 0.2 - 0.18 * k, az], azimuth: azimuth + (random() - 0.5) * 0.9, length: length * (0.9 - 0.12 * k), width: bough.width * 0.85, snow: 0, droop: droop * 1.2 }, random)
  }
}

export function spruceGeometry(shape: SpruceShape, seed: number): THREE.BufferGeometry {
  const random = seededRandom(seed)
  const b = new MeshBuilder()
  trunk(b, shape, random)
  core(b, shape)
  for (let i = 0; i < shape.whorls - 2; i++) skirt(b, shape, i, random)
  const from = b.pos.length / 3
  for (let i = 0; i < shape.whorls; i++) whorl(b, shape, i, random)
  return softenFoliage(b.build(true), from, (y) => axisAt(shape, y), 0.4)
}

/** A juniper bush: boughs arching out from the middle, a drift heaped round its foot */
export function bushGeometry(seed: number): THREE.BufferGeometry {
  const random = seededRandom(seed)
  const b = new MeshBuilder()
  const n = 12
  for (let j = 0; j < n; j++) {
    const up = j > 8
    addSpray(
      b,
      {
        at: [0, 0.1 + random() * 0.15, 0],
        azimuth: (j / n) * Math.PI * 2 + random() * 0.4,
        length: up ? 0.55 : lerp(0.7, 1.15, random()),
        width: 0.2,
        rise: up ? 1.5 : lerp(0.35, 0.8, random()),
        droop: up ? 0.3 : lerp(0.5, 0.75, random()),
        roll: (random() - 0.5) * 0.5,
        snow: 0.8,
        shade: 1.15,
      },
      random
    )
  }
  mound(b, [0, 0.02, 0], 0.5, 0.3, 0.3, random() * 9)
  revolve(b, [{ r: 0.2, y: 0, c: BARK }, { r: 0.14, y: 0.4, c: BARK }, { r: 0, y: 0.5, c: BARK }], 5)
  return b.build()
}

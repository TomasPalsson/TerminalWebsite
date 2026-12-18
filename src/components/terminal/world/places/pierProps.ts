import * as THREE from 'three'
import { lathe, rod, tube, type Part } from '../../room/geometry'
import { SEA_LEVEL } from '../terrain'
import { BELL, BENCH, GALLOWS_X, HALF, LANTERNS, LANTERN_HEIGHT, MOORINGS, PX, ROD, ROD_BUTT, ROD_TIP, TOP, Z1 } from './pierLayout'
import { BARREL, CARGO } from './pierModels'
import { blob, coil, crate, drift, slab, stick, type Vec3 } from './pierShapes'

const TAR = '#241f1a'
const OLD = '#4d4338'
const IRON = '#18191b'
const SNOW = '#dfe9f5'

/** Where lantern i hangs: inboard of its post */
export const lanternAt = (i: number): Vec3 => [LANTERNS[i].x - LANTERNS[i].side * 0.36, TOP + LANTERN_HEIGHT, LANTERNS[i].z]

/** A cage lantern: four corner wires, a base, a roof wearing snow. Origin is the middle of the flame. */
export function lanternBody(at: Vec3): Part[] {
  const [x, y, z] = at
  const parts: Part[] = []
  for (const [a, b] of [[-1, -1], [-1, 1], [1, -1], [1, 1]]) parts.push({ shape: rod(0.007, 0.2, 5), color: IRON, at: [x + a * 0.07, y, z + b * 0.07] })
  parts.push({ shape: slab(0.2, 0.025, 0.2, 0.006), color: IRON, at: [x, y - 0.11, z] })
  parts.push({ shape: rod(0.12, 0.07, 4, 0.03), color: IRON, at: [x, y + 0.135, z], turn: [0, Math.PI / 4, 0] })
  parts.push({ shape: rod(0.012, 0.06, 6), color: IRON, at: [x, y + 0.2, z] })
  parts.push({ ...drift(x, y + 0.165, z, 0.1, 0.045) })
  return parts
}

/** A post at the edge with an arm reaching over the walkway and the lantern's chain */
export function lanternPostParts(): Part[] {
  return LANTERNS.flatMap(({ x, z, side }, i): Part[] => {
    const top = TOP + LANTERN_HEIGHT + 0.42
    const [lx, ly] = lanternAt(i)
    return [
      { shape: slab(0.1, top - TOP + 0.05, 0.1, 0.012), color: TAR, at: [x, (top + TOP) / 2 - 0.02, z], turn: [0, 0, side * 0.012] },
      { shape: slab(0.62, 0.07, 0.07, 0.01), color: TAR, at: [x - side * 0.24, top - 0.03, z] },
      stick([x - side * 0.04, top - 0.52, z], [x - side * 0.36, top - 0.06, z], 0.016, TAR),
      { shape: rod(0.004, 0.2, 4), color: IRON, at: [lx, ly + 0.3, z] },
      drift(x, top + 0.0, z, 0.065, 0.05),
      drift(x - side * 0.24, top + 0.005, z, 0.3, 0.035, 0.04),
      ...lanternBody([lx, ly, z]),
    ]
  })
}

/** A bench of three thick boards with a back, snow lying along the seat */
export function benchParts(): Part[] {
  const { x, z } = BENCH
  const parts: Part[] = []
  for (const sx of [-0.62, 0.62]) {
    parts.push({ shape: slab(0.07, 0.46, 0.4, 0.008), color: TAR, at: [x + sx, TOP + 0.23, z] })
    parts.push({ shape: slab(0.07, 0.5, 0.06, 0.008), color: TAR, at: [x + sx, TOP + 0.7, z + 0.2], turn: [0.1, 0, 0] })
  }
  for (const k of [-1, 0, 1]) parts.push({ shape: slab(1.46, 0.045, 0.13, 0.012), color: OLD, at: [x, TOP + 0.45, z + k * 0.135], turn: [0, 0, k * 0.004] })
  for (const k of [0, 1]) parts.push({ shape: slab(1.4, 0.1, 0.03, 0.006), color: OLD, at: [x, TOP + 0.6 + k * 0.17, z + 0.23 + k * 0.03], turn: [0.1, 0, 0] })
  parts.push({ shape: slab(0.85, 0.03, 0.2, 0.01), color: SNOW, at: [x - 0.2, TOP + 0.485, z + 0.12], turn: [0, 0, 0.01] })
  parts.push({ shape: slab(1.34, 0.025, 0.05, 0.01), color: SNOW, at: [x, TOP + 0.745, z + 0.252], turn: [0.1, 0, 0] })
  return parts
}

/** Rod, reel and the forked rest that holds it out over the water */
export function rodParts(): Part[] {
  const grip = new THREE.Vector3(...ROD_BUTT).lerp(new THREE.Vector3(...ROD_TIP), 0.12).toArray() as Vec3
  const reel: Vec3 = new THREE.Vector3(...ROD_BUTT).lerp(new THREE.Vector3(...ROD_TIP), 0.16).add(new THREE.Vector3(0, -0.07, 0)).toArray() as Vec3
  return [
    stick(ROD_BUTT, ROD_TIP, 0.021, '#2b2620', 0.004, 8),
    stick(ROD_BUTT, grip, 0.025, '#7a6544', 0.025, 8),
    { shape: rod(0.045, 0.05, 14), color: '#8d8f93', at: reel, turn: [0, 0, Math.PI / 2] },
    stick([ROD.x - 0.07, TOP, ROD.z], [ROD.x - 0.1, TOP + 0.6, ROD.z + 0.02], 0.02, TAR),
    stick([ROD.x + 0.11, TOP, ROD.z], [ROD.x + 0.12, TOP + 0.64, ROD.z - 0.03], 0.02, TAR),
    { shape: slab(0.34, 0.06, 0.06, 0.01), color: TAR, at: [ROD.x + 0.01, TOP + 0.04, ROD.z] },
    drift(ROD.x, TOP + 0.01, ROD.z, 0.3, 0.06),
  ]
}

/** The wedge of snow on each of the iron posts the boat is tied to: the posts themselves are in pierModels */
export const bollardParts = (): Part[] => MOORINGS.map(({ x, z }) => drift(x, TOP + 0.59, z, 0.12, 0.05))

/** A net float, hard plastic gone dull, with the eye its line goes through and a turn of that line */
function netFloat(x: number, z: number, tint: string, lean: number): Part[] {
  return [
    { shape: blob(0.115, 0.13, 0.115), color: tint, at: [x, TOP + 0.115, z], turn: [lean, 0, lean * 0.6] },
    { shape: rod(0.03, 0.05, 8), color: '#2a2c2e', at: [x + Math.sin(lean) * 0.12, TOP + 0.235, z - Math.sin(lean * 0.6) * 0.12], turn: [lean, 0, lean * 0.6] },
    { shape: tube([[x, TOP + 0.25, z], [x + 0.08, TOP + 0.12, z + 0.1], [x + 0.14, TOP + 0.02, z + 0.16], [x + 0.3, TOP + 0.015, z + 0.12]], 0.012, 5, 14), color: '#8f7d58' },
  ]
}

/** Gallows post at the west edge, its arm out over the planks, a lifebuoy hung on the post */
export function gallowsParts(): Part[] {
  const top = BELL.y + 0.24
  const reach = BELL.x - GALLOWS_X
  return [
    { shape: slab(0.13, top - TOP, 0.13, 0.012), color: TAR, at: [GALLOWS_X, (top + TOP) / 2, BELL.z] },
    { shape: slab(reach + 0.2, 0.09, 0.09, 0.01), color: TAR, at: [GALLOWS_X + reach / 2 + 0.05, top - 0.06, BELL.z] },
    stick([GALLOWS_X, top - 0.7, BELL.z], [GALLOWS_X + reach * 0.7, top - 0.1, BELL.z], 0.025, TAR),
    drift(GALLOWS_X + reach / 2, top - 0.005, BELL.z, 0.55, 0.045, 0.06),
    drift(GALLOWS_X, top - 0.02, BELL.z, 0.1, 0.05),
    // The hook the lifebuoy hangs on, and the snow along its top
    { shape: slab(0.03, 0.12, 0.05, 0.004), color: IRON, at: [GALLOWS_X + 0.09, TOP + 1.55, BELL.z] },
    drift(GALLOWS_X + 0.16, TOP + 1.545, BELL.z, 0.07, 0.035, 0.1),
  ]
}

/** Where the fish crates stand, behind the scanned sea chest: one on the boards, one on top of it and askew */
const BELOW: Vec3 = [CARGO[0] - 0.22, TOP, CARGO[2] + 0.05]
const ABOVE: Vec3 = [CARGO[0] - 0.2, TOP + 0.34, CARGO[2] - 0.08]

/** Fish crates, coils of rope, net floats and a bucket round the scanned chest and barrel: what a pier is for */
export function cargoParts(): Part[] {
  return [
    ...crate(...BELOW, Math.PI / 2 - 0.04, 0.62, 0.34, 0.36, '#5f5040'),
    ...crate(...ABOVE, Math.PI / 2 + 0.16, 0.56, 0.3, 0.36, '#715f47'),
    // Snow heaped in the hollow of the barrel's head
    drift(BARREL[0], TOP + 0.7, BARREL[2], 0.2, 0.05),
    ...netFloat(PX + 0.92, -42.45, '#a8522c', 0.5),
    ...netFloat(PX + 0.98, -41.62, '#b08a2e', -0.35),
    ...coil(PX + 0.62, TOP, -42.0, 0.26, 3, '#8f7d58'),
    ...coil(PX + HALF - 0.45, TOP, MOORINGS[0].z + 0.65, 0.2, 2, '#a8946a'),
    ...coil(PX - 0.9, TOP, -56.2, 0.22, 3, '#8f7d58'),
    { shape: lathe([[0.001, 0], [0.12, 0], [0.145, 0.22], [0.001, 0.22]], 14), color: '#6a6e72', at: [PX - 1.0, TOP, -53.3] },
    { shape: rod(0.138, 0.02, 14), color: '#9fc5d6', at: [PX - 1.0, TOP + 0.2, -53.3] },
  ]
}


const SILVER = ['#aeb9bf', '#9fadb6', '#bcc6cb']

/** Herring heaped in a crate that lies along the pier, heads to either end */
function fishPile(x: number, y: number, z: number, count: number, seed: number): Part[] {
  return Array.from({ length: count }, (_, i): Part => ({
    shape: blob(0.115, 0.022, 0.032),
    color: SILVER[(i + seed) % 3],
    at: [x + Math.sin(i * 2.4 + seed) * 0.07, y + (i % 3) * 0.012, z + Math.cos(i * 1.7 + seed) * 0.15],
    turn: [Math.sin(i + seed) * 0.15, Math.PI / 2 + Math.sin(i * 1.3 + seed) * 0.5, Math.cos(i * 2 + seed) * 0.2],
  }))
}

export const MUG: Vec3 = [BENCH.x + 0.52, TOP + 0.5, BENCH.z + 0.02]

/** What someone left on the bench: an enamel mug still steaming, and a thermos */
export function benchStoryParts(): Part[] {
  const [mx, my, mz] = MUG
  return [
    { shape: lathe([[0.001, 0], [0.036, 0], [0.04, 0.01], [0.042, 0.09], [0.04, 0.095], [0.001, 0.09]], 14), color: '#3d6aa8', at: [mx, my, mz] },
    { shape: tube([[mx + 0.04, my + 0.075, mz], [mx + 0.075, my + 0.07, mz], [mx + 0.075, my + 0.03, mz], [mx + 0.04, my + 0.02, mz]], 0.006, 5, 12), color: '#d8d6cc' },
    { shape: rod(0.036, 0.004, 14), color: '#2a1d14', at: [mx, my + 0.088, mz] },
    { shape: lathe([[0.001, 0], [0.04, 0], [0.043, 0.02], [0.043, 0.26], [0.034, 0.285], [0.025, 0.3], [0.001, 0.3]], 14), color: '#a33b2a', at: [mx - 0.2, my - 0.002, mz + 0.04] },
    { shape: rod(0.036, 0.05, 12), color: '#c9ccd0', at: [mx - 0.2, my + 0.325, mz + 0.04] },
  ]
}

/** A gull asleep on the last post, head under its wing, a pinch of snow on its back */
export function gullParts(): Part[] {
  const [x, y, z] = [PX - HALF + 0.12, TOP + 0.52, Z1 + 0.2]
  return [
    { shape: rod(0.085, 0.62, 10, 0.075), color: TAR, at: [x, TOP + 0.26, z] },
    { shape: blob(0.075, 0.07, 0.12), color: '#e8eaec', at: [x, y + 0.1, z], turn: [-0.12, 0, 0] },
    { shape: blob(0.07, 0.04, 0.1), color: '#8f99a3', at: [x, y + 0.14, z + 0.02], turn: [-0.12, 0, 0] },
    { shape: blob(0.04, 0.04, 0.045), color: '#e8eaec', at: [x + 0.03, y + 0.15, z - 0.09] },
    { shape: new THREE.ConeGeometry(0.012, 0.06, 6).rotateX(-Math.PI / 2), color: '#d99a2a', at: [x + 0.05, y + 0.13, z - 0.125] },
    { shape: blob(0.04, 0.035, 0.06), color: '#e8eaec', at: [x, y + 0.1, z + 0.14], turn: [0.3, 0, 0] },
    { shape: blob(0.018, 0.01, 0.12), color: '#2d3036', at: [x - 0.045, y + 0.15, z + 0.2], turn: [0.25, 0.1, 0] },
    { shape: blob(0.018, 0.01, 0.12), color: '#2d3036', at: [x + 0.045, y + 0.15, z + 0.2], turn: [0.25, -0.1, 0] },
    drift(x, y + 0.17, z + 0.03, 0.04, 0.02),
  ]
}

/** A tin bucket with its water frozen over, a herring's tail sticking out */
export function bucketParts(x: number, z: number): Part[] {
  return [
    { shape: lathe([[0.001, 0], [0.095, 0], [0.13, 0.26], [0.001, 0.26]], 14), color: '#6f7479', at: [x, TOP, z] },
    { shape: rod(0.127, 0.012, 14), color: '#a9cde0', at: [x, TOP + 0.235, z] },
    { shape: tube([[x - 0.13, TOP + 0.25, z], [x - 0.08, TOP + 0.4, z + 0.02], [x + 0.08, TOP + 0.4, z - 0.02], [x + 0.13, TOP + 0.25, z]], 0.006, 5, 14), color: IRON },
    { shape: blob(0.03, 0.006, 0.014), color: '#aeb9bf', at: [x + 0.04, TOP + 0.245, z + 0.02], turn: [0, 0.8, 0.1] },
    drift(x + 0.01, TOP + 0.245, z - 0.02, 0.07, 0.025),
  ]
}

/** An iron ladder down the east edge to the water, where the boat lies */
export function ladderParts(): Part[] {
  const [x, z] = [PX + HALF + 0.045, MOORINGS[0].z + 1.7]
  const [top, bottom] = [TOP + 0.42, SEA_LEVEL - 0.55]
  const rungs = Array.from({ length: 9 }, (_, i): Part => ({ shape: rod(0.012, 0.4, 6), color: IRON, at: [x, bottom + 0.3 + i * 0.28, z], turn: [Math.PI / 2, 0, 0] }))
  return [
    ...[-0.2, 0.2].flatMap((dz): Part[] => [
      { shape: rod(0.016, top - bottom, 6), color: IRON, at: [x, (top + bottom) / 2, z + dz] },
      { shape: tube([[x, top - 0.02, z + dz], [x + 0.1, top + 0.02, z + dz], [x + 0.12, top - 0.1, z + dz]], 0.014, 5, 8), color: IRON },
    ]),
    ...rungs,
  ]
}

export const storyParts = (): Part[] => [
  ...ladderParts(),
  ...benchStoryParts(),
  ...gullParts(),
  ...bucketParts(PX + 1.0, Z1 + 2.3),
  ...fishPile(ABOVE[0], ABOVE[1] + 0.27, ABOVE[2], 6, 7),
]

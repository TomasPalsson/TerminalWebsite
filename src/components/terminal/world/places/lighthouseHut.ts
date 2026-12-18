import * as THREE from 'three'
import { box, lathe, rod, tube, type Part } from '../../room/geometry'
import { seededRandom } from '../../random'
import { made, sawn } from './farmSurface'
import { boulder, put } from './lighthouseGeometry'
import { kind } from './stoneSurface'

/** The keeper's hut stands here, in the tower's frame, and its door and window look at the way in */
export const HUT = { x: 7.2, z: 1.4, w: 4.2, d: 3.3, wall: 2.4 }
const BASE_Y = 0.32
const WALL_TOP = BASE_Y + HUT.wall
const RISE = 1.05
const WALL = '#bfbbad'
const TRIM = '#d6d3c7'
const ROOF = '#2b2f36'
const WOOD = '#2c1d14'
const IRON = '#2a2d33'
const SNOW = '#dfe9f5'

const shade = (color: string, k: number) => `#${new THREE.Color(color).multiplyScalar(k).getHexString()}`
/** A sawn board, its grain along its length */
const board = (w: number, h: number, d: number) => sawn(box(w, h, d, 0.001))

/** Triangle filling the gable end under the roof */
function gable(): THREE.BufferGeometry {
  const shape = new THREE.Shape([new THREE.Vector2(-HUT.d / 2, 0), new THREE.Vector2(HUT.d / 2, 0), new THREE.Vector2(0, RISE)])
  return new THREE.ExtrudeGeometry(shape, { depth: HUT.w - 0.1, bevelEnabled: false }).translate(0, 0, -(HUT.w - 0.1) / 2).rotateY(Math.PI / 2)
}

/** Upright painted boards on all four walls, no two quite alike, cut to the roof's slope on the gable ends; the house behind them is dark */
function walls(): Part[] {
  const random = seededRandom(23)
  const out: Part[] = []
  const tint = () => shade(WALL, 0.86 + random() * 0.2)
  for (const s of [1, -1]) {
    for (let i = 0; i < 21; i++) out.push(put(board(0.188, HUT.wall, 0.045), tint(), [HUT.x - 2.0 + i * 0.2, BASE_Y + HUT.wall / 2, HUT.z + s * (HUT.d / 2 - 0.02 + random() * 0.006)]))
    for (let i = 0; i < 16; i++) {
      const dz = -HUT.d / 2 + ((i + 0.5) * HUT.d) / 16
      const h = HUT.wall + 0.03 + RISE * Math.max(0, 1 - Math.abs(dz) / (HUT.d / 2))
      out.push(put(board(0.194, h, 0.045), tint(), [HUT.x + s * (HUT.w / 2 - 0.02 + random() * 0.006), BASE_Y + h / 2, HUT.z + dz], [0, Math.PI / 2, 0]))
    }
  }
  // A board up each slope of the gables, over the ends of the wall boards
  const slope = Math.atan(RISE / (HUT.d / 2))
  for (const end of [-1, 1]) {
    for (const s of [1, -1]) out.push(put(board(0.05, 0.2, HUT.d / 2 / Math.cos(slope) + 0.06), TRIM, [HUT.x + end * (HUT.w / 2 + 0.012), WALL_TOP + RISE / 2 + 0.02, HUT.z + (s * HUT.d) / 4], [s * slope, 0, 0]))
  }
  return [
    ...made('paint', out),
    put(box(HUT.w - 0.07, HUT.wall, HUT.d - 0.07, 0.001), '#17181a', [HUT.x, BASE_Y + HUT.wall / 2, HUT.z]),
    put(gable(), '#17181a', [HUT.x, WALL_TOP, HUT.z]),
  ]
}

/** Sheets of iron under their load of snow, which hangs over the eave in a lip with icicles; barge boards up the gables */
function roofParts(): Part[] {
  const [alpha, span] = [0.5, 2.3]
  const out: Part[] = []
  for (const s of [1, -1]) {
    const c: [number, number, number] = [HUT.x, WALL_TOP + 0.14 + (span / 2) * Math.sin(alpha), HUT.z + s * (HUT.d / 2 + 0.28 - (span / 2) * Math.cos(alpha))]
    out.push(kind('iron', put(box(HUT.w + 0.6, 0.12, span, 0.04), ROOF, c, [s * alpha + (s > 0 ? 0.01 : -0.02), 0, 0])))
    out.push(put(box(HUT.w + 0.7, 0.2, span - 0.1, 0.09), SNOW, [c[0] + 0.03, c[1] + 0.13, c[2] + s * 0.02], [s * alpha, 0, 0]))
    for (const end of [-1, 1]) out.push(made('paint', put(board(0.05, 0.16, span + 0.04), TRIM, [c[0] + end * (HUT.w / 2 + 0.31), c[1] - 0.01, c[2]], [s * alpha, 0, 0])))
    for (let i = 0; i < 9; i++) out.push(made('smooth', put(new THREE.CylinderGeometry(0.03, 0, 0.16 + ((i * 7) % 5) * 0.07, 6), '#cfe9f6', [HUT.x - 2 + i * 0.5, WALL_TOP - 0.05, HUT.z + s * (HUT.d / 2 + 0.3)])))
  }
  return out
}

/** A plank door on strap hinges in its painted frame, and the stone steps up to it */
function door(fz: number): Part[] {
  const [x, y] = [HUT.x + 1.0, BASE_Y + 0.95]
  const planks = [0, 1, 2, 3, 4].map((i) => put(board(0.172, 1.9, 0.05), shade(WOOD, 0.9 + ((i * 7) % 4) * 0.09), [x - 0.36 + i * 0.18, y, fz + 0.03]))
  return [
    ...planks,
    ...made('paint', [
      ...[-1, 1].map((s) => put(board(0.09, 2.0, 0.1), TRIM, [x + s * 0.495, y + 0.03, fz + 0.04])),
      put(board(1.08, 0.09, 0.11), TRIM, [x, y + 1.0, fz + 0.045]),
    ]),
    ...kind('iron', [
      ...[-0.6, 0.6].map((up) => put(box(0.7, 0.05, 0.015, 0.001), IRON, [x - 0.08, y + up, fz + 0.062])),
      put(box(0.05, 0.14, 0.05, 0.01), IRON, [x + 0.33, y, fz + 0.08]),
    ]),
    put(box(1.4, 0.18, 0.6, 0.05), '#858995', [x, BASE_Y + 0.09, fz + 0.3]),
    put(box(1.1, 0.14, 0.4, 0.05), '#858995', [x, BASE_Y + 0.0, fz + 0.62]),
  ]
}

/** The window on the +z face: a painted frame and sill, bars across, and behind them the lit room, which the shader paints on the pane */
function front(): Part[] {
  const fz = HUT.z + HUT.d / 2
  const [x, y, w, h] = [HUT.x - 1.05, 1.55, 0.95, 0.9]
  return [
    ...made('paint', [
      put(board(w + 0.18, 0.1, 0.16), TRIM, [x, y + h / 2 + 0.05, fz + 0.03]),
      put(board(w + 0.24, 0.07, 0.22), TRIM, [x, y - h / 2 - 0.04, fz + 0.06]),
      put(board(0.08, h, 0.14), TRIM, [x - w / 2 - 0.04, y, fz + 0.03]),
      put(board(0.08, h, 0.14), TRIM, [x + w / 2 + 0.04, y, fz + 0.03]),
      put(board(0.035, h, 0.04), TRIM, [x, y, fz + 0.045]),
      put(board(w, 0.035, 0.04), TRIM, [x, y + 0.12, fz + 0.045]),
    ]),
    put(box(w + 0.22, 0.05, 0.2, 0.02), SNOW, [x, y - h / 2 + 0.01, fz + 0.07]),
    kind('room', put(box(w, h, 0.04, 0.001), '#ffb45c', [x, y, fz + 0.0])),
    ...door(fz),
  ]
}

/** What stands around the hut: its footing and chimney, an upturned boat, oars, lobster pots, a bench, a coil of rope */
function yardParts(): Part[] {
  const [bx, bz] = [HUT.x - 0.5, HUT.z + HUT.d / 2 + 2.6]
  const hull = new THREE.SphereGeometry(1, 28, 14, 0, Math.PI * 2, 0, Math.PI / 2).scale(1.45, 0.52, 0.62)
  return [
    put(box(HUT.w + 0.3, BASE_Y + 0.1, HUT.d + 0.3, 0.06), '#858995', [HUT.x, (BASE_Y + 0.1) / 2 - 0.05, HUT.z]),
    made('plain', put(box(0.55, 1.6, 0.55, 0.05), '#5d5a58', [HUT.x - 1.2, WALL_TOP + 1.05, HUT.z - 0.5])),
    put(box(0.7, 0.14, 0.7, 0.05), SNOW, [HUT.x - 1.2, WALL_TOP + 1.88, HUT.z - 0.5]),
    // Upturned rowing boat with its keel snowed over, and a pair of oars against the wall
    made('paint', put(hull, '#27384a', [bx, 0.0, bz], [0, 0.35, 0.03])),
    put(board(2.7, 0.06, 0.1), '#7a6a52', [bx, 0.5, bz], [0, 0.35, 0.03]),
    put(rod(0.025, 2.6, 6), '#7a6a52', [HUT.x + 2.25, 1.3, HUT.z + 0.7], [0.06, 0, 0.18]),
    put(board(0.14, 0.7, 0.03), '#7a6a52', [HUT.x + 2.4, 0.4, HUT.z + 0.7], [0.06, 0, 0.18]),
    // Lobster pots, two high, and a float
    put(board(0.7, 0.4, 0.5), '#5a4630', [HUT.x + 2.6, 0.2, HUT.z - 0.4], [0, 0.4, 0]),
    put(board(0.7, 0.4, 0.5), '#5a4630', [HUT.x + 2.55, 0.6, HUT.z - 0.4], [0, 0.55, 0]),
    made('smooth', put(boulder(0.34, 4, [1.2, 0.5, 1.2]), '#c64a1e', [HUT.x + 2.6, 0.26, HUT.z + 0.4])),
    kind('iron', put(lathe([[0.2, 0], [0.22, 0.06], [0.2, 0.12]], 14), IRON, [HUT.x + 2.6, 0.2, HUT.z + 0.4])),
    // A bench by the door
    put(board(1.3, 0.07, 0.34), '#4a3a2a', [HUT.x - 0.1, 0.46, HUT.z + HUT.d / 2 + 0.35]),
    ...kind('iron', [-0.65, 0.45].map((dx) => put(box(0.07, 0.46, 0.3, 0.001), IRON, [HUT.x + dx, 0.23, HUT.z + HUT.d / 2 + 0.35]))),
    // Rope coiled by the door, and a lamp hung over it
    put(new THREE.TorusGeometry(0.2, 0.045, 6, 20).rotateX(Math.PI / 2), '#6e5a3a', [HUT.x + 0.1, 0.1, HUT.z + HUT.d / 2 + 1.0]),
    kind('iron', put(tube([[HUT.x + 1.6, WALL_TOP - 0.2, HUT.z + HUT.d / 2 + 0.1], [HUT.x + 1.6, WALL_TOP - 0.38, HUT.z + HUT.d / 2 + 0.3]], 0.012, 4), '#15161a', [0, 0, 0])),
    // The small lamp by the door: a bright colour that `weather` turns to light
    made('smooth', put(new THREE.SphereGeometry(0.07, 10, 8), '#ffd9a0', [HUT.x + 1.6, WALL_TOP - 0.46, HUT.z + HUT.d / 2 + 0.3])),
  ]
}

/** The blind back wall: a dark window with its shutter hung open, and the winter's firewood stacked under the eave */
function backParts(): Part[] {
  const bz = HUT.z - HUT.d / 2
  const logs: Part[] = []
  for (let row = 0; row < 4; row++) {
    for (let i = 0; i < 7 - row; i++) {
      const x = HUT.x - 1.7 + row * 0.12 + i * 0.27
      logs.push(put(new THREE.CylinderGeometry(0.115, 0.115, 0.85, 7), i % 2 ? '#5b4630' : '#4a3828', [x, 0.13 + row * 0.215, bz - 0.5 + ((i * 7) % 3) * 0.03], [Math.PI / 2, 0, 0]))
    }
  }
  return [
    ...made('wood', logs),
    made('smooth', put(box(0.8, 0.8, 0.04, 0.001), '#0c1016', [HUT.x + 0.9, 1.65, bz - 0.01])),
    ...made('paint', [
      put(board(0.94, 0.07, 0.1), TRIM, [HUT.x + 0.9, 2.08, bz - 0.04]),
      put(board(0.94, 0.07, 0.14), TRIM, [HUT.x + 0.9, 1.22, bz - 0.06]),
      put(board(0.46, 0.8, 0.04), '#3b5a4a', [HUT.x + 1.35, 1.65, bz - 0.12], [0, 0.9, 0]),
    ]),
    put(box(0.2, 0.6, 0.12, 0.04), SNOW, [HUT.x - 1.2, 0.0, bz - 0.7]),
  ]
}

export const hutParts = (): Part[] => [...walls(), ...yardParts(), ...roofParts(), ...front(), ...backParts()]

export const WINDOW_AT: [number, number, number] = [HUT.x - 1.05, 1.55, HUT.z + HUT.d / 2 + 0.8]
export const HUT_SOLID = { x: HUT.x, z: HUT.z, w: HUT.w + 0.3, d: HUT.d + 0.3 }

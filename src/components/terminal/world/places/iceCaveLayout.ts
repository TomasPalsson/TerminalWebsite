import { seededRandom } from '../../random'
import { PLACES, groundAt, levelOf } from '../terrain'
import type { Solid } from '../colliders'

/** Where everything stands in the ice cave: numbers only, so shapes, shaders, sound and tests agree */

export const FLOOR = levelOf('cave')
export const CZ = PLACES.cave.z
/** Front face of the wall, the back of the cave, half its width and the height of its crown */
export const MOUTH = 71.45
export const BACK = 80.6
export const HALF = 2.0
export const APEX = 3.7
/** The vault is a squarish arch: how square */
const SQUARE = 2.6
/** The last stretch of the cave narrows to a dome */
export const APSE = 1.3

/** Height of the vault over the floor at sideways offset `zp` from the axis */
export function vaultHeight(zp: number): number {
  const k = Math.min(1, Math.abs(zp) / HALF)
  return APEX * (1 - k ** SQUARE) ** (1 / SQUARE)
}

/** How much the cave narrows at x: 1 along the hall, 0 at the very back */
export const apse = (x: number) => (x < BACK - APSE ? 1 : Math.sqrt(Math.max(0.0004, 1 - ((x - (BACK - APSE)) / APSE) ** 2)))

export type Crystal = { name: string; freq: number; color: string; x: number; z: number; h: number; r: number; lean: [number, number] }

/** D minor pentatonic over seven crystals, low to high from the left (north) wall to the right */
const SCALE: [string, number, string, number][] = [
  ['D4', 293.66, '#8a5cff', 1.5],
  ['F4', 349.23, '#4a7dff', 1.9],
  ['G4', 392, '#1fd0e0', 1.6],
  ['A4', 440, '#3fe58f', 2.5],
  ['C5', 523.25, '#ffd24a', 1.8],
  ['D5', 587.33, '#ff8a4a', 1.4],
  ['F5', 698.46, '#ff5aa8', 1.15],
]

export const CRYSTALS: Crystal[] = SCALE.map(([name, freq, color, h], i) => {
  const away = (i - 3) / 3
  return { name, freq, color, h, r: 0.17 + h * 0.05, x: 79.95 - 0.5 * away * away, z: CZ + (i - 3) * 0.4, lean: [away * 0.2, -0.07 - 0.06 * Math.abs(away)] }
})

export const POOL = { x: 75.85, z: CZ, a: 1.6, b: 0.86, y: FLOOR + 0.035 }
export const LAMP_AT: [number, number, number] = [74.2, FLOOR + 2.7, CZ - 1.2]

/** Where the drops let go, relative to nothing: x, z, seconds between them, offset, seconds of falling */
export const DROPS: { x: number; z: number; period: number; offset: number }[] = [
  [75.2, CZ - 0.2, 6.3, 0.4], [76.3, CZ + 0.35, 8.1, 3.1], [75.7, CZ - 0.45, 9.7, 6.2], [74.9, CZ + 0.3, 11.3, 1.7], [76.8, CZ - 0.15, 7.4, 5.0], [75.4, CZ + 0.5, 13.1, 9.0],
].map(([x, z, period, offset]) => ({ x, z, period, offset }))

/** How far a drop falls before it reaches the pool, and for how long */
export const DROP_TIP = FLOOR + vaultHeight(0.3) - 0.5
export const FALL_TIME = Math.sqrt((2 * (DROP_TIP - POOL.y)) / 9.8)

export const FALL = { x: MOUTH, z: -26.45, half: 2.85, top: FLOOR + 5.4 }

export type Column = { x: number; z: number; base: number; h: number; r: number; yaw: number; tint: number }

const ROWS = 11
const PITCH = 1.08
const ROW = PITCH * 0.866

/** Basalt organ pipes packed on a hexagonal lattice, tallest by the cave, lower and ragged towards the ends */
export function layoutColumns(): Column[] {
  const random = seededRandom(77)
  const out: Column[] = []
  for (let k = 0; k < ROWS; k++) {
    const span = 14.5 - 0.5 * k
    const x0 = MOUTH + 0.5 + k * ROW
    for (let j = -Math.ceil(span / PITCH); j <= Math.ceil(span / PITCH); j++) {
      const dz = j * PITCH + (k % 2) * PITCH * 0.5
      if (Math.abs(dz) > span) continue
      const x = x0 + (random() - 0.5) * 0.1
      const z = CZ + dz + (random() - 0.5) * 0.08
      const void_ = Math.abs(dz) < HALF + 0.45
      const inFall = Math.abs(z - FALL.z) < FALL.half + 0.4 && k < 3
      const env = Math.exp(-((dz / 10.5) ** 2))
      // Ragged skyline: most pipes near the crest, some snapped short, a few left standing as spikes; the back rows climb
      const r1 = random()
      const snap = r1 < 0.16 ? -(1.2 + 2.4 * random()) : r1 > 0.93 ? 1.1 + 1.2 * random() : 0
      const top = FLOOR + 2.2 + (6.4 * env * (0.74 + 0.26 * random()) + (random() - 0.5) * 2.2 * env + snap * (0.4 + env)) + k * 0.12
      const g = groundAt(x, z)
      const r = 0.56 * (0.94 + 0.08 * random())
      const yaw = random() * Math.PI
      const tint = random()
      if (void_) {
        if (x > BACK + 0.4) continue
        out.push({ x, z, base: FLOOR + APEX + 0.55, h: Math.max(1.2, top - FLOOR - APEX - 0.55), r, yaw, tint })
        continue
      }
      const topAt = inFall ? Math.min(top, FALL.top + 0.45 + k * 0.5) : top
      const h = Math.min(9.4, topAt - g)
      if (h < 0.8) continue
      out.push({ x, z, base: g - 0.5, h: h + 0.5, r, yaw, tint })
    }
  }
  return out
}

/** The wall on both sides, the cave's own walls and its back, the ice at the foot of the fall, the pool */
export const SOLIDS: Solid[] = [
  { x: 79, z: CZ - 8.6, w: 15, d: 13.2 },
  { x: 79, z: CZ + 8.6, w: 15, d: 13.2 },
  { x: BACK + 3.2, z: CZ, w: 6.4, d: 2 * HALF + 0.2 },
  { x: FALL.x - 0.45, z: FALL.z, w: 1.6, d: FALL.half * 2 - 0.4 },
  { x: POOL.x, z: POOL.z, w: POOL.a * 1.7, d: POOL.b * 1.55 },
  ...CRYSTALS.map((c): Solid => ({ x: c.x, z: c.z, r: c.r * 0.9 })),
]

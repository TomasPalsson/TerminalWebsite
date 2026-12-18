import type { Solid } from '../colliders'
import { groundAt } from '../terrain'

/**
 * Where the turf church stands and how big everything about it is. It has a frame of its own: the middle of its
 * floor is the origin, its door looks along +z, y is up from the floor. The knoll west of the cabin is not level, so
 * everything outside the church asks `landAt` for the height of the snow where it stands.
 */

/** The top of the low rise between the cabin and the campfire, in the world's metres */
export const SITE = { x: -22.5, z: 0 } as const
/** Radians about y that carry the church's +z onto the way its door looks: east, towards the cabin */
export const FACING = 1.45
const [COS, SIN] = [Math.cos(FACING), Math.sin(FACING)]

/** A spot of the church's frame in the world */
export const toWorld = (x: number, z: number): { x: number; z: number } => ({ x: SITE.x + x * COS + z * SIN, z: SITE.z - x * SIN + z * COS })

/** The timber nave: width, length, height of its walls, and how far the ridge stands above them */
export const NAVE = { w: 3.3, l: 5.4, wall: 1.9, rise: 1.55 } as const
export const RIDGE = NAVE.wall + NAVE.rise
/** How far the turf walls stand out from the timber at their foot */
export const TURF = 1.7

/** The floor lies on the highest ground under the nave, so no corner of it hangs in the air */
export const FLOOR = Math.max(...[-1, 0, 1].flatMap((i) => [-1, 0, 1].map((j) => groundAt(toWorld((i * NAVE.w) / 2, (j * NAVE.l) / 2).x, toWorld((i * NAVE.w) / 2, (j * NAVE.l) / 2).z))))

/** Height of the snow at a spot of the church's frame, above its floor (so never above 0 under the nave) */
export function landAt(x: number, z: number): number {
  const at = toWorld(x, z)
  return groundAt(at.x, at.z) - FLOOR
}

/** The churchyard wall runs round this rectangle; the gate is in the middle of its front */
export const YARD = { x: 4.7, back: -5.9, front: 6.0 } as const
export const GATE = { z: YARD.front, half: 0.75, beam: 2.2, post: 2.9 } as const
/** The bell hangs over the gateway, between its beam and its little roof; the rope is made fast to the post on the right going in */
export const BELL = { x: 0, y: 2.76, z: GATE.z } as const

/**
 * Whether a spot of the world is in the churchyard or on its wall, with `berth` metres to spare all round. Animals
 * that go where they please ask this and stay out: the wall would not stop them, and the dead are left in peace.
 */
export function inChurchyard(x: number, z: number, berth = 0.6): boolean {
  const [dx, dz] = [x - SITE.x, z - SITE.z]
  const [across, along] = [dx * COS - dz * SIN, dx * SIN + dz * COS]
  return Math.abs(across) < YARD.x + berth && along > YARD.back - berth && along < YARD.front + berth
}

/** One grave marker: where, how it has come to lean (radians forwards and sideways), how tall, and what of */
export type Marker = { x: number; z: number; yaw: number; lean: [number, number]; tall: number; iron?: boolean }

export const MARKERS: Marker[] = [
  { x: -3.3, z: 4.3, yaw: 0.2, lean: [0.1, -0.16], tall: 0.95 },
  { x: -2.1, z: 4.9, yaw: -0.15, lean: [-0.07, 0.1], tall: 0.8 },
  { x: 2.7, z: 4.5, yaw: 0.1, lean: [0.14, 0.07], tall: 1.0 },
  { x: 3.8, z: 3.0, yaw: -0.3, lean: [-0.05, -0.2], tall: 0.75, iron: true },
  { x: 3.9, z: -0.4, yaw: 1.4, lean: [0.12, 0.05], tall: 0.9 },
  { x: -3.9, z: -1.2, yaw: 1.7, lean: [-0.18, 0.04], tall: 0.85 },
  { x: -3.6, z: 1.9, yaw: 0.4, lean: [0.06, 0.13], tall: 0.7, iron: true },
]

/** The lantern hangs from a bracket beside the door: the middle of its flame */
export const LANTERN = { x: 0.82, y: 1.72, z: NAVE.l / 2 + 0.3 } as const

/** How thick the churchyard wall is, for whoever walks into it */
const THICK = 0.6

function wallSolid(x: number, z: number, w: number, d: number): Solid {
  return { ...toWorld(x, z), w, d, turn: FACING }
}

/** The church with its turf walls, the yard wall on all four sides with the gateway left open, its posts, and the markers */
export const SOLIDS: Solid[] = [
  wallSolid(0, 0, NAVE.w + 2 * TURF - 1.2, NAVE.l + 0.1),
  wallSolid(0, YARD.back, 2 * YARD.x + THICK, THICK),
  wallSolid(-YARD.x, (YARD.back + YARD.front) / 2, THICK, YARD.front - YARD.back + THICK),
  wallSolid(YARD.x, (YARD.back + YARD.front) / 2, THICK, YARD.front - YARD.back + THICK),
  ...[-1, 1].map((side) => wallSolid((side * (YARD.x + GATE.half + 0.1)) / 2, YARD.front, YARD.x - GATE.half - 0.1, THICK)),
  ...[-1, 1].map((side): Solid => ({ ...toWorld(side * (GATE.half + 0.08), GATE.z), r: 0.1 })),
  ...MARKERS.map((m): Solid => ({ ...toWorld(m.x, m.z), r: 0.1 })),
]

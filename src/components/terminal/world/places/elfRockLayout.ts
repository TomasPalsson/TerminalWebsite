import type { Sdf } from '../../room/cat/surfaceNets'
import { frontAt, rockField, type Pocket } from './elfRockField'
import type { Vec3 } from './elfRockGeo'

/** `flush`: stands on a timbered wall that is built in front of the niche, not sunk into the rock */
export type Door = { x: number; y: number; w: number; h: number; color: string; shutter: string; flush?: boolean }
export type Window = { x: number; y: number; r: number; win: number; shutter: string; flush?: boolean }

/** Rock space, front is +z. Three tiers: the foot, the middle shelf, the crest */
const TERRACES: Pocket[] = [
  { at: [-0.45, 0.48, 1.25], yaw: 0, half: [0.78, 0.48, 0.5], round: 0.14 },
  { at: [0.45, 1.45, 1.0], yaw: 0, half: [1.0, 0.43, 0.55], round: 0.16 },
  { at: [-0.65, 2.32, 0.35], yaw: 0, half: [0.9, 0.4, 0.5], round: 0.16 },
]

export const DOORS: Door[] = [
  { x: -0.5, y: 0.0, w: 0.35, h: 0.6, color: '#d4493a', shutter: '#6e2a24', flush: true },
  { x: 0.95, y: 1.02, w: 0.27, h: 0.47, color: '#3d95cc', shutter: '#244b63', flush: true },
  { x: -0.95, y: 1.9, w: 0.26, h: 0.44, color: '#e8b63a', shutter: '#7a5d1f', flush: true },
  { x: -1.62, y: 0.2, w: 0.2, h: 0.35, color: '#5fb375', shutter: '#2e5a39' },
]

export const WINDOWS: Window[] = [
  { x: 0.05, y: 0.4, r: 0.085, win: 1, shutter: '#6e2a24', flush: true },
  { x: -1.0, y: 0.42, r: 0.058, win: 2, shutter: '#6e2a24', flush: true },
  { x: 0.3, y: 1.4, r: 0.075, win: 3, shutter: '#244b63', flush: true },
  { x: 1.15, y: 1.45, r: 0.05, win: 4, shutter: '#244b63', flush: true },
  { x: -0.45, y: 2.3, r: 0.075, win: 5, shutter: '#7a5d1f', flush: true },
  { x: -1.2, y: 2.35, r: 0.05, win: 6, shutter: '#7a5d1f', flush: true },
  { x: -1.9, y: 0.5, r: 0.05, win: 7, shutter: '#2e5a39' },
  { x: -0.55, y: 2.95, r: 0.07, win: 8, shutter: '#7a5d1f' },
  { x: 1.1, y: 2.25, r: 0.05, win: 9, shutter: '#244b63' },
]

/** A place on the carved rock: the back wall of its niche, and which way it faces */
export type Placed<T> = T & { at: Vec3; yaw: number }

export type Plan = { field: Sdf; doors: Placed<Door>[]; windows: Placed<Window>[]; pockets: Pocket[] }

const DOOR_BACK = 0.16
const WINDOW_BACK = 0.05
const REACH = 0.12

/** Cuts a niche into the rock at a surface point, and returns where its back wall is */
function cut(field: Sdf, x: number, y: number, half: [number, number], back: number, lift: number): { place: { at: Vec3; yaw: number }; pocket: Pocket } {
  const { at, normal } = frontAt(field, x, y)
  const len = Math.hypot(normal[0], normal[2]) || 1
  const [nx, nz] = [normal[0] / len, normal[2] / len]
  const hz = (back + REACH) / 2
  const k = REACH - hz
  const pocket: Pocket = { at: [at[0] + nx * k, at[1] + lift, at[2] + nz * k], yaw: Math.atan2(nx, nz), half: [half[0], half[1], hz], round: 0.05 }
  return { place: { at: [at[0] - nx * back, at[1], at[2] - nz * back], yaw: pocket.yaw }, pocket }
}

/** Finds each door and window on the shelved rock and cuts its niche; the field returned has everything cut */
export function plan(): Plan {
  const pockets: Pocket[] = [...TERRACES]
  const shelved = rockField(TERRACES)
  const doors = DOORS.map((d) => {
    const { place, pocket } = cut(shelved, d.x, d.y, [d.w / 2 + 0.06, d.h / 2 + 0.04], d.flush ? 0 : DOOR_BACK, d.h / 2 + 0.01)
    pockets.push(pocket)
    return { ...d, ...place }
  })
  const windows = WINDOWS.map((w) => {
    const { place, pocket } = cut(shelved, w.x, w.y, [w.r + 0.035, w.r + 0.035], w.flush ? 0 : WINDOW_BACK, 0)
    pockets.push(pocket)
    return { ...w, ...place }
  })
  return { field: rockField(pockets), doors, windows, pockets }
}

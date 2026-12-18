import * as THREE from 'three'
import type { Part } from '../../room/geometry'
import { box } from '../../room/geometry'
import { seededRandom } from '../../random'
import { board } from './cabinGeo'
import { painted, sleek, stony, timber } from './dressLook'
import { DOOR, FLOOR, GROUND, PITCH, RIDGE_Y, WALL_TOP, WINDOW, X_OUT, Z_MID, Z_NORTH, Z_SOUTH } from './cabinDims'

/** An opening in a wall, in the face's own u (along) and y */
type Hole = { u0: number; u1: number; y0: number; y1: number }

/** One outside face: where it stands, which way it looks (yaw), how long, and what is cut out of it */
type Face = { at: [number, number]; yaw: number; len: number; gable: boolean; holes: Hole[] }

const DOOR_HOLE: Hole = { u0: DOOR.x - DOOR.w / 2, u1: DOOR.x + DOOR.w / 2, y0: FLOOR - 0.1, y1: FLOOR + DOOR.h }
const WINDOW_HOLE: Hole = { u0: WINDOW.x - WINDOW.w / 2, u1: WINDOW.x + WINDOW.w / 2, y0: WINDOW.y - WINDOW.h / 2, y1: WINDOW.y + WINDOW.h / 2 }

const FACES: Face[] = [
  { at: [0, Z_SOUTH], yaw: 0, len: 2 * X_OUT, gable: false, holes: [DOOR_HOLE] },
  { at: [0, Z_NORTH], yaw: Math.PI, len: 2 * X_OUT, gable: false, holes: [WINDOW_HOLE] },
  { at: [X_OUT, Z_MID], yaw: Math.PI / 2, len: Z_SOUTH - Z_NORTH, gable: true, holes: [] },
  { at: [-X_OUT, Z_MID], yaw: -Math.PI / 2, len: Z_SOUTH - Z_NORTH, gable: true, holes: [] },
]

const BLACKS = ['#1f2227', '#262a30', '#22252b', '#30333a', '#1d2025', '#2a2c32', '#34312c', '#3a3d43']
/** Height of the round windows under the gables' peaks */
export const ATTIC_Y = 3.35
const STEP = 0.142
const WIDTH = 0.152

/** Vertical ranges of a board left after the openings it runs into */
function pieces(u: number, y0: number, y1: number, holes: Hole[]): [number, number][] {
  let spans: [number, number][] = [[y0, y1]]
  for (const h of holes) {
    if (u + WIDTH / 2 < h.u0 || u - WIDTH / 2 > h.u1) continue
    spans = spans.flatMap(([a, b]): [number, number][] => [[a, Math.min(b, h.y0)], [Math.max(a, h.y1), b]]).filter(([a, b]) => b - a > 0.04)
  }
  return spans
}

/** Black-stained vertical boards over a face, a little out of true each, the way they weather */
function faceBoards(face: Face, seed: number): Part[] {
  const random = seededRandom(seed)
  const [c, s] = [Math.cos(face.yaw), Math.sin(face.yaw)]
  const count = Math.round(face.len / STEP)
  const parts: Part[] = []
  for (let i = 0; i < count; i++) {
    const u = -face.len / 2 + (i + 0.5) * STEP
    const top = face.gable ? RIDGE_Y - PITCH * Math.abs(u) - 0.06 : WALL_TOP
    const slope = face.gable ? -PITCH * Math.sign(u || 1) : 0
    const bottom = GROUND - 0.1
    for (const [a, b] of pieces(u, bottom, top, face.holes)) {
      const height = b - a
      // Pieces of a board that is cut by an opening keep the roof line only at the top
      const lean = (random() - 0.5) * 0.012
      const out = (i % 2) * 0.012 + random() * 0.004
      parts.push({
        shape: board(WIDTH, height, 0.04, b === top ? slope : 0),
        color: BLACKS[Math.floor(random() * BLACKS.length)],
        at: [face.at[0] + u * c + s * out, (a + b) / 2, face.at[1] - u * s + c * out],
        turn: [0, face.yaw, lean],
      })
    }
  }
  return timber(parts)
}

/** White paint on the casings, as on every black house up here; it has had many winters */
const CASING = '#e2ded2'

/** Posts at the corners, the window's and the door's casings, the sill and the doorstep stone */
function trims(): Part[] {
  const dark = CASING
  const corners = [[-1, Z_NORTH], [1, Z_NORTH], [-1, Z_SOUTH], [1, Z_SOUTH]].map(
    ([sx, z]): Part => ({ shape: box(0.2, WALL_TOP - GROUND + 0.25, 0.2, 0.02), color: '#1b1c1f', at: [sx * X_OUT, (WALL_TOP + GROUND) / 2 + 0.1, z] })
  )
  const wy = WINDOW.y
  const casing = (w: number, h: number, x: number, y: number): Part => ({ shape: box(w, h, 0.07, 0.004), color: dark, at: [x, y, Z_NORTH - 0.02] })
  const window: Part[] = [
    casing(0.13, WINDOW.h + 0.26, -WINDOW.w / 2 - 0.065, wy),
    casing(0.13, WINDOW.h + 0.26, WINDOW.w / 2 + 0.065, wy),
    casing(WINDOW.w + 0.26, 0.14, 0, wy + WINDOW.h / 2 + 0.07),
    { shape: box(WINDOW.w + 0.4, 0.07, 0.24, 0.02), color: '#1a1b1e', at: [0, wy - WINDOW.h / 2 - 0.04, Z_NORTH - 0.08], turn: [0.06, 0, 0] },
  ]
  const door: Part[] = [
    { shape: box(0.11, DOOR.h + 0.08, 0.08, 0.004), color: dark, at: [DOOR.x - DOOR.w / 2 - 0.055, FLOOR + DOOR.h / 2, Z_SOUTH + 0.02] },
    { shape: box(0.11, DOOR.h + 0.08, 0.08, 0.004), color: dark, at: [DOOR.x + DOOR.w / 2 + 0.055, FLOOR + DOOR.h / 2, Z_SOUTH + 0.02] },
    { shape: box(DOOR.w + 0.33, 0.13, 0.09, 0.004), color: dark, at: [DOOR.x, FLOOR + DOOR.h + 0.065, Z_SOUTH + 0.025] },
    { shape: box(DOOR.w + 0.1, 0.1, 0.34, 0.025), color: '#2d3036', at: [DOOR.x, FLOOR - 0.04, Z_SOUTH - 0.06] },
  ]
  const attic = [-1, 1].flatMap((sx): Part[] => [
    { shape: new THREE.TorusGeometry(0.21, 0.03, 6, 20), color: '#2a2c31', at: [sx * (X_OUT + 0.02), ATTIC_Y, Z_MID], turn: [0, Math.PI / 2, 0] },
    { shape: new THREE.CircleGeometry(0.19, 20), color: '#0c0c0e', at: [sx * (X_OUT + 0.004), ATTIC_Y, Z_MID], turn: [0, sx * (Math.PI / 2), 0] },
  ])
  const step = door.pop() as Part
  const sill = window.pop() as Part
  return [...timber([...corners, sill]), ...painted([...window, ...door]), stony(step), ...sleek(attic)]
}

/** Steel bars at the window's quarters, set in the middle of the wall's thickness */
function mullions(): Part[] {
  const steel = '#101317'
  const bars = [-1, 0, 1].map((k): Part => ({ shape: box(0.05, WINDOW.h, 0.06, 0.004), color: steel, at: [WINDOW.x + k * (WINDOW.w / 4), WINDOW.y, WINDOW.z] }))
  const frame: Part[] = [
    { shape: box(WINDOW.w + 0.04, 0.05, 0.06, 0.004), color: steel, at: [WINDOW.x, WINDOW.y + WINDOW.h / 2, WINDOW.z] },
    { shape: box(WINDOW.w + 0.04, 0.05, 0.06, 0.004), color: steel, at: [WINDOW.x, WINDOW.y - WINDOW.h / 2, WINDOW.z] },
    { shape: box(0.05, WINDOW.h, 0.06, 0.004), color: steel, at: [-WINDOW.w / 2, WINDOW.y, WINDOW.z] },
    { shape: box(0.05, WINDOW.h, 0.06, 0.004), color: steel, at: [WINDOW.w / 2, WINDOW.y, WINDOW.z] },
    { shape: box(WINDOW.w, 0.04, 0.06, 0.004), color: steel, at: [WINDOW.x, WINDOW.y + 0.31, WINDOW.z] },
  ]
  return sleek([...bars, ...frame])
}

/** The walls, standing round the room */
export const wallParts = (): Part[] => [...FACES.flatMap((face, i) => faceBoards(face, 11 + i * 5)), ...trims(), ...mullions()]

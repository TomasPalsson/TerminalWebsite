import * as THREE from 'three'
import { box, tube, type Part } from '../../room/geometry'
import { seededRandom } from '../../random'
import { made, sawn } from './farmSurface'
import { backParts } from './churchBack'
import { LANTERN, NAVE, RIDGE } from './churchLayout'
import { glowing, kind } from './stoneSurface'

type Vec3 = [number, number, number]

/**
 * The timber of the turf church, in its own frame (churchLayout.ts): a front of upright boards tarred black, with
 * white trim, a red door, one small window with a light behind it and a cross on the ridge; a plainer back; and the
 * lantern on its bracket by the door. The turf that covers the rest is churchTurf.ts.
 */

const [TAR, TRIM, DOOR, IRON] = ['#17181b', '#d8d6cc', '#5a211c', '#222428']
const FRONT = NAVE.l / 2
/** How steep the roof is, radians from level */
export const PITCH = Math.atan(NAVE.rise / (NAVE.w / 2))
/** The lit window over the door: its middle, width and height */
export const WINDOW = { y: 2.62, w: 0.5, h: 0.56 } as const
export const DOORWAY = { w: 0.84, h: 1.78 } as const
/** The small window over the altar, in the back gable */
export const BACK_WINDOW = { y: 1.5, w: 0.5, h: 0.62 } as const
/** How much the pane of the back window glows by itself (`aCoat.x`): candlelight through old glass */
const CANDLE = 0.8

const [QUARTER, EULER] = [new THREE.Quaternion(), new THREE.Euler()]

/** A part turned yaw-first, the order a builder thinks in, said over in the order a `Part` is read */
export function put(shape: THREE.BufferGeometry, color: string, at: Vec3, turn: Vec3 = [0, 0, 0]): Part {
  const { x, y, z } = EULER.setFromQuaternion(QUARTER.setFromEuler(EULER.set(turn[0], turn[1], turn[2], 'YXZ')), 'XYZ')
  return { shape, color, at, turn: [x, y, z] }
}

const shade = (color: string, k: number) => `#${new THREE.Color(color).multiplyScalar(k).getHexString()}`
/** A sawn board, its grain along its length */
export const board = (w: number, h: number, d: number) => sawn(box(w, h, d, 0.001))

/** How far a batten stands proud of the boards whose joint it covers, and how wide it is */
export const BATTEN = { proud: 0.026, w: 0.052 } as const

/** A door or a window in a gable: half its width with its frame, and from where to where it stands */
type Hole = { half: number; from: number; to: number }

/** The stretches of an upright at `x`, from the ground to `top`, that no opening takes: a batten stops at a frame */
export function clearOf(x: number, top: number, holes: Hole[]): [number, number][] {
  let runs: [number, number][] = [[-0.3, top]]
  for (const hole of holes.filter((h) => Math.abs(x) < h.half)) {
    runs = runs.flatMap(([from, to]): [number, number][] => [[from, Math.min(to, hole.from)], [Math.max(from, hole.to), to]])
  }
  return runs.filter(([from, to]) => to - from > 0.05)
}

/** How high the boards stand at a place across the gable: to the wall plate at the corners, to the ridge in the middle */
const boardTop = (x: number) => NAVE.wall + 0.3 + NAVE.rise * Math.max(0, 1 - Math.abs(x) / (NAVE.w / 2))

/**
 * One gable end of upright tarred boards, cut to the roof's slope, a batten over every joint (so the wall has a
 * relief the moon can find), no two boards quite in one plane, with white boards up both slopes and down both corners
 */
function gable(z: number, face: number, seed: number, holes: Hole[]): Part[] {
  const random = seededRandom(seed)
  const count = 18
  const wide = NAVE.w / count
  const boards = Array.from({ length: count }, (_, i) => {
    const x = -NAVE.w / 2 + (i + 0.5) * wide
    const h = boardTop(x)
    return put(board(wide + 0.004, h, 0.045), shade(TAR, 0.8 + random() * 0.5), [x, h / 2 - 0.3, z + face * random() * 0.006], [0, (random() - 0.5) * 0.05, 0])
  })
  const battens = Array.from({ length: count - 1 }, (_, i) => -NAVE.w / 2 + (i + 1) * wide).flatMap((x) =>
    clearOf(x, boardTop(x) - 0.04, holes).map(([from, to]) =>
      put(board(BATTEN.w, to - from, 0.03), shade(TAR, 0.75 + random() * 0.6), [x + (random() - 0.5) * 0.008, (from + to) / 2, z + face * BATTEN.proud], [0, (random() - 0.5) * 0.06, 0])
    )
  )
  const long = NAVE.w / 2 / Math.cos(PITCH) + 0.22
  const barges = [-1, 1].map((side) => put(board(long, 0.24, 0.05), TRIM, [side * (NAVE.w / 4 + 0.03), NAVE.wall + NAVE.rise / 2 + 0.03, z + face * 0.07], [0, 0, -side * PITCH]))
  const corners = [-1, 1].map((side) => put(board(0.13, NAVE.wall + 0.25, 0.05), TRIM, [side * (NAVE.w / 2 - 0.05), NAVE.wall / 2 - 0.12, z + face * 0.07]))
  return made('paint', [...boards, ...battens, ...barges, ...corners])
}

/** A plank door in its white frame, on strap hinges, with a ring to pull it to */
function door(): Part[] {
  const z = FRONT + 0.03
  const { w, h } = DOORWAY
  const planks = [0, 1, 2, 3].map((i) => put(board(w / 4 - 0.004, h, 0.05), shade(DOOR, 0.85 + ((i * 7) % 4) * 0.1), [-w / 2 + ((i + 0.5) * w) / 4, h / 2, z]))
  return [
    ...made('paint', [
      ...planks,
      ...[-1, 1].map((side) => put(board(0.1, h + 0.1, 0.09), TRIM, [side * (w / 2 + 0.05), h / 2 + 0.05, z + 0.02])),
      put(board(w + 0.34, 0.11, 0.11), TRIM, [0, h + 0.1, z + 0.03]),
    ]),
    ...kind('iron', [
      ...[0.35, h - 0.3].map((y) => put(box(w * 0.7, 0.05, 0.014, 0.001), IRON, [-w * 0.12, y, z + 0.033])),
      put(new THREE.TorusGeometry(0.045, 0.009, 5, 12), IRON, [w / 2 - 0.13, h * 0.52, z + 0.04]),
    ]),
  ]
}

/** The window over the door: a white frame, a sill with snow on it, a cross of glazing bars, and the lit room on the pane */
function window(): Part[] {
  const z = FRONT + 0.03
  const { y, w, h } = WINDOW
  return [
    ...made('paint', [
      put(board(w + 0.2, 0.08, 0.1), TRIM, [0, y + h / 2 + 0.04, z + 0.03]),
      put(board(w + 0.24, 0.06, 0.15), TRIM, [0, y - h / 2 - 0.03, z + 0.05]),
      ...[-1, 1].map((side) => put(board(0.08, h, 0.1), TRIM, [side * (w / 2 + 0.04), y, z + 0.03])),
      put(board(0.03, h, 0.03), TRIM, [0, y, z + 0.035]),
      put(board(w, 0.03, 0.03), TRIM, [0, y + 0.02, z + 0.035]),
    ]),
    kind('room', put(box(w, h, 0.04, 0.001), '#ffb45c', [0, y, z])),
  ]
}

/** The back has one small window too, over the altar: a single candle burns there, far dimmer than the lamp at the front */
function backWindow(): Part[] {
  const z = -FRONT - 0.03
  const { y, w, h } = BACK_WINDOW
  return [
    ...made('paint', [
      put(board(w + 0.2, 0.08, 0.1), TRIM, [0, y + h / 2 + 0.04, z - 0.03]),
      put(board(w + 0.24, 0.06, 0.15), TRIM, [0, y - h / 2 - 0.03, z - 0.05]),
      ...[-1, 1].map((side) => put(board(0.08, h, 0.1), TRIM, [side * (w / 2 + 0.04), y, z - 0.03])),
      put(board(0.03, h, 0.03), TRIM, [0, y, z - 0.035]),
      put(board(w, 0.03, 0.03), TRIM, [0, y + 0.02, z - 0.035]),
    ]),
    glowing(CANDLE, made('smooth', put(box(w, h, 0.04, 0.001), '#b87a34', [0, y, z]))),
  ]
}

/** The cross on the ridge over the door, white, on a short foot */
function ridgeCross(): Part[] {
  const [y, z] = [RIDGE + 0.28, FRONT - 0.12]
  return made('paint', [put(board(0.075, 0.95, 0.06), TRIM, [0, y + 0.3, z]), put(board(0.46, 0.075, 0.06), TRIM, [0, y + 0.48, z])])
}

/** An iron lantern with glass sides, hung from a bracket beside the door; its flame is drawn apart */
function lantern(): Part[] {
  const { x, y, z } = LANTERN
  const bars = [[-1, -1], [-1, 1], [1, -1], [1, 1]].map(([a, b]) => put(new THREE.CylinderGeometry(0.006, 0.006, 0.2, 5), IRON, [x + a * 0.055, y, z + b * 0.055]))
  return kind('iron', [
    put(tube([[x, y + 0.42, FRONT + 0.02], [x, y + 0.45, z - 0.05], [x, y + 0.36, z], [x, y + 0.17, z]], 0.01, 5, 12), IRON, [0, 0, 0]),
    put(new THREE.CylinderGeometry(0.03, 0.1, 0.08, 4), IRON, [x, y + 0.14, z], [0, Math.PI / 4, 0]),
    put(box(0.14, 0.02, 0.14, 0.001), IRON, [x, y - 0.1, z]),
    ...bars,
  ])
}

/** All the timber and iron of the church itself */
const FRONT_HOLES: Hole[] = [
  { half: DOORWAY.w / 2 + 0.17, from: -0.3, to: DOORWAY.h + 0.16 },
  { half: WINDOW.w / 2 + 0.12, from: WINDOW.y - WINDOW.h / 2 - 0.06, to: WINDOW.y + WINDOW.h / 2 + 0.08 },
]
const BACK_HOLES: Hole[] = [{ half: BACK_WINDOW.w / 2 + 0.12, from: BACK_WINDOW.y - BACK_WINDOW.h / 2 - 0.06, to: BACK_WINDOW.y + BACK_WINDOW.h / 2 + 0.08 }]

export const timberParts = (): Part[] => [...gable(FRONT, 1, 31, FRONT_HOLES), ...gable(-FRONT, -1, 47, BACK_HOLES), ...door(), ...window(), ...backWindow(), ...backParts(), ...ridgeCross(), ...lantern()]

import { DESK_TOP_Y, ROOM } from '../exhibits'
import type { ModelName } from '../SceneModels'

type Vec3 = [number, number, number]

/** Where a model stands; `turn` is its yaw, or a full rotation when it leans */
export type Placement = {
  model: ModelName
  at: Vec3
  turn?: number | Vec3
  scale?: number
  /** Too small to notice on a phone, so it is not worth the download there */
  detail?: boolean
}

const D = DESK_TOP_Y
const F = ROOM.floorY

/** Clusters on the desk: reading and analogue things to the left, the electronics bench to the right */
export const ON_DESK: Placement[] = [
  // Back left, behind the lamp
  { model: 'encyclopedia', at: [-0.56, D, -0.5], turn: 0.06 },
  { model: 'horse', at: [-0.36, D, -0.47], turn: 0.5 },
  { model: 'frame_dark', at: [-1.1, D, -0.28], turn: Math.PI / 2 - 2.6 },
  { model: 'thermos', at: [-1.14, D, 0.02], turn: 2.4 },
  // Front left: work on paper
  { model: 'notebook', at: [-0.98, D + 0.006, 0.7], turn: 0.18 },
  { model: 'spectacles', at: [-0.84, D + 0.02, 0.66], turn: 2.5, detail: true },
  { model: 'pencil_cup', at: [-0.69, D, 0.2], turn: 0.4 },
  { model: 'watch', at: [-0.66, D, 0.82], turn: 1.2, detail: true },
  // Right: the bench
  { model: 'multimeter', at: [1.13, D, 0.1], turn: -0.5, detail: true },
  { model: 'circuit_board', at: [1.06, D, 0.5], turn: 0.3, scale: 0.6, detail: true },
  { model: 'screwdriver', at: [1.16, D, 0.78], turn: 0.3, detail: true },
  { model: 'croissant', at: [0.86, D + 0.006, 0.76], turn: 0.7, scale: 0.72 },
  { model: 'cine_camera', at: [1.12, D, -0.5], turn: -0.5, scale: 1.3, detail: true },
]

/** Drawn with its live screen (see Screens), so the two drift as one */
export const SCOPE = { at: [0.6, D - 0.008, -0.2] as Vec3, turn: -0.22 } as const

/** Left wall, under the posters: television and hi-fi (see HiFi) on a long sideboard */
export const SIDEBOARD = { x: ROOM.minX + 0.3, top: F + 0.678, z: 1.85 } as const
export const TELEVISION = { at: [SIDEBOARD.x, SIDEBOARD.top, 1.18] as Vec3, turn: Math.PI / 2 - 0.25, scale: 1.12 } as const
/** Middle of the glass, in the television's own space */
export const TV_SCREEN: Vec3 = [0, 0.243, 0.181]
const LISTENING: Placement[] = [
  { model: 'sideboard', at: [SIDEBOARD.x, F, SIDEBOARD.z], turn: Math.PI / 2 },
  { model: 'television', ...TELEVISION },
  { model: 'frame_light', at: [SIDEBOARD.x - 0.06, SIDEBOARD.top, 1.56], turn: 0.15 },
  { model: 'gamepad', at: [SIDEBOARD.x + 0.5, F, 1.1], turn: 1.2, detail: true },
]

/** Right wall, under the whiteboard: somewhere to sit */
const SITTING: Placement[] = [
  { model: 'sofa', at: [2.74, F, 1.02], turn: -Math.PI / 2 },
  { model: 'pillow', at: [2.78, F + 0.39, 0.42], turn: -1.25, scale: 0.8 },
  { model: 'coffee_table', at: [1.99, F, 1.12], scale: 0.9 },
  { model: 'chess', at: [1.99, F + 0.351, 1.2], turn: 0.2, scale: 0.62, detail: true },
  { model: 'notebook_closed', at: [1.95, F + 0.351, 0.76], turn: 0.5, detail: true },
  { model: 'tall_table', at: [2.92, F, 2.2] },
  { model: 'pipe_lamp', at: [2.92, F + 0.76, 2.2], turn: -2.2 },
]

/** The wall behind the desk: seen on foot, in the opening shot and in the film */
export const SHELF = { x: 0.85, z: ROOM.maxZ - 0.27 } as const
const STORAGE: Placement[] = [
  { model: 'steel_shelves', at: [SHELF.x, F, SHELF.z], turn: Math.PI },
  { model: 'cardboard_box', at: [SHELF.x - 0.28, F + 0.16, SHELF.z], turn: 1.65, scale: 0.8 },
  { model: 'suitcase', at: [SHELF.x + 0.2, F + 0.16, SHELF.z], turn: 0.05, scale: 0.6 },
  { model: 'projector', at: [SHELF.x + 0.26, F + 0.65, SHELF.z], turn: 1.9, scale: 0.75 },
  { model: 'encyclopedia', at: [SHELF.x - 0.3, F + 0.65, SHELF.z], turn: Math.PI },
  { model: 'microscope', at: [SHELF.x + 0.3, F + 1.14, SHELF.z], turn: 2.6 },
  { model: 'moon_rock', at: [SHELF.x - 0.05, F + 1.14, SHELF.z], turn: 0.4 },
  { model: 'vase', at: [SHELF.x - 0.35, F + 1.14, SHELF.z], scale: 0.8 },
  { model: 'alarm_clock', at: [SHELF.x + 0.1, F + 1.63, SHELF.z], turn: Math.PI + 0.3 },
  { model: 'boombox', at: [SHELF.x - 0.1, F + 2.12, SHELF.z], turn: Math.PI - 0.15, scale: 0.7 },
  { model: 'thermos', at: [SHELF.x - 0.36, F + 1.63, SHELF.z], turn: 1 },
  { model: 'cine_camera', at: [SHELF.x + 0.37, F + 1.63, SHELF.z], turn: 2.8, scale: 1.2 },
  { model: 'cardboard_box', at: [2.92, F, 3.82], turn: 0.2 },
  // Beside the sideboard's end, clear of the opening into the nook
  { model: 'plant', at: [-2.85, F, 3.45], turn: 2, scale: 1.1 },
  { model: 'ukulele', at: [ROOM.maxX - 0.05, 0.45, 4.1], turn: [0, -Math.PI / 2, 0.08], scale: 1.25 },
  { model: 'wall_phone', at: [-2.35, 0.35, ROOM.maxZ - 0.1], turn: Math.PI },
]

/** Seen from the desk */
export const AROUND_ROOM: Placement[] = [...LISTENING, ...SITTING]
/** Only reachable on foot */
export const BEHIND: Placement[] = STORAGE

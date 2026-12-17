/** Where the cabin's shell stands, in the room's own metres. The inner room is x -3.2..3.2, z -0.8..5.2. */
export const X_OUT = 3.45
export const Z_NORTH = -1.05
export const Z_SOUTH = 5.45
export const Z_MID = (Z_NORTH + Z_SOUTH) / 2
export const GROUND = -0.98
export const FLOOR = -0.86
export const WALL_TOP = 2.65
export const RIDGE_Y = 4.15
/** Roof plane height over the wall's outer face */
const PLATE_Y = 2.7
export const PITCH = (RIDGE_Y - PLATE_Y) / (Z_MID - Z_NORTH)
/** How far sheet and eaves reach past the walls */
export const OVERHANG = 0.3

/** Height of the roof's sheet at z */
export const roofY = (z: number) => RIDGE_Y - PITCH * Math.abs(z - Z_MID)

export const DOOR = { x: -1.35, w: 0.94, h: 2.06 }
export const WINDOW = { x: 0, y: 0.68, w: 4.2, h: 1.86, z: -0.925 }
export const STOVE = { x: -0.3, z: 4.84 }

import { PLACES, groundAt, levelOf } from '../terrain'

/** Where the lighthouse stands and which way it looks; everything is built in its own frame: door on +z, y up from the ground */
export const SITE = PLACES.lighthouse
export const GROUND = levelOf('lighthouse')
/** Turns the tower's frame so the door faces the cabin */
export const YAW = Math.atan2(PLACES.cabin.x - SITE.x, PLACES.cabin.z - SITE.z)
const [SIN, COS] = [Math.sin(YAW), Math.cos(YAW)]

export const toWorld = (lx: number, lz: number): [number, number] => [SITE.x + lx * COS + lz * SIN, SITE.z - lx * SIN + lz * COS]

/** Height of the ground at a point of the tower's frame, above the tower's own ground */
export const heightAt = (lx: number, lz: number) => {
  const [x, z] = toWorld(lx, lz)
  return groundAt(x, z) - GROUND
}

/** Top of the stone foot, where the door sill is */
export const PLINTH = 0.84
export const SHAFT_TOP = 12.3
/** The gallery floor */
export const FLOOR = 12.62
export const LAMP_Y = 13.75
export const RAIL_R = 2.08
export const TOP = 17.2
/** Seaward, in the tower's frame: the north of the world */
export const NORTH = Math.atan2(Math.sin(YAW), -Math.cos(YAW))

/** Outer radius of the tapering shaft at a height */
export const shaftRadius = (y: number) => 1.98 - (y - PLINTH) * 0.052

/** Where the eyes are when sitting out on the gallery: beyond the rail, a little round from the door, in the tower's frame */
export const SEAT_LOCAL: [number, number, number] = [Math.sin(0.62) * 2.55, FLOOR + 1.62, Math.cos(0.62) * 2.55]

export function gallerySeat(): [number, number, number] {
  const [x, z] = toWorld(SEAT_LOCAL[0], SEAT_LOCAL[2])
  return [x, GROUND + SEAT_LOCAL[1], z]
}

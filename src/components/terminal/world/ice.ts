import { PLACES, noise2 } from './terrain'

const { x: LAKE_X, z: LAKE_Z, r: LAKE_R } = PLACES.lake

/** How far the lake's ice reaches in a direction */
export const edgeAt = (angle: number) => LAKE_R * (0.68 + 0.1 * (noise2(Math.cos(angle) * 2 + 9, Math.sin(angle) * 2) - 0.5) * 2)
export const onIce = (x: number, z: number) => Math.hypot(x - LAKE_X, z - LAKE_Z) < edgeAt(Math.atan2(z - LAKE_Z, x - LAKE_X))

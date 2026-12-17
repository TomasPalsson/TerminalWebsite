import { PLACES, groundAt } from '../terrain'

/** Where everything on the farm stands. Local coordinates: x towards the houses (east), z south, metres from PLACES.farm. */
export const FX = PLACES.farm.x
export const FZ = PLACES.farm.z

export const ground = (lx: number, lz: number) => groundAt(FX + lx, FZ + lz)

/** The fold: fenced ground on the side that faces the cabin */
export const PEN = { x0: -11, x1: 1, z0: -4.5, z1: 4.5 }
/** Things standing inside the fold that the sheep go round: the trough and the bucket beside it */
export const KEEP_OUT = [{ x0: -3.5, x1: -1.3, z0: 3.3, z1: 4.0 }]

/** The open gate, in the west fence, towards the cabin */
export const GATE = { z0: -3.7, z1: -1.7 }

/** Three houses side by side, fronts facing the fold */
export const HOUSE = { front: 4.2, depth: 6.4, width: 5.1, zs: [-3.9, 0, 3.9] as readonly number[], eaves: 0.82, ridge: 3.1 }

/** Height of the turf roof's slope above the ground at a sideways offset from a ridge */
export const roofAt = (dz: number) => 1.0 + (2.35 - Math.abs(dz)) * (2.1 / 2.35)

/** Things people can touch, and the lantern, where they hang */
export const SPOTS = {
  knock: [HOUSE.front - 0.14, 0.95, HOUSE.zs[1]] as const,
  lantern: [HOUSE.front - 0.42, 2.0, HOUSE.zs[2] - 0.6] as const,
  hay: [3.0, 0.0, 3.3] as const,
}

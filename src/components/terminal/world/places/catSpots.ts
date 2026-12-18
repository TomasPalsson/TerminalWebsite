import { FX, FZ, PEN } from './farmLayout'

export type Pt = { x: number; z: number }

/**
 * Somewhere the farm cat likes to sit. `heading` is the way it faces there, radians about y (0 is +z). A perch is a
 * spot above the ground: `up` metres over it, reached by a leap from `foot`; `edge` is how far from the spot, towards
 * the foot, the perch ends.
 */
export type Spot = Pt & { heading: number; up?: number; foot?: Pt; edge?: number }

const at = (lx: number, lz: number): Pt => ({ x: FX + lx, z: FZ + lz })

/** Where Sámur the dog waits, on the doorstep of the middle house: the cat gives it a wide berth */
export const DOG = at(3.1, -1.2)
/** No nearer the dog's doorstep than this, metres */
export const SHY = 1.4
/** How far outside the fold's fence the cat stays */
const CLEAR = 0.3

/** All in the yard between the fold and the house fronts, so that no way from one to another crosses the fold */
export const SPOTS: readonly Spot[] = [
  // On the lower hay bale at the end of the row, looking out over the yard
  { ...at(2.45, 6.05), heading: -2.2, up: 1.05, foot: at(2.45, 4.8), edge: 0.5 },
  // Under the lantern by the last house's door
  { ...at(3.5, 2.9), heading: -Math.PI / 2 },
  // By the fence, watching the sheep
  { ...at(1.65, 1.2), heading: -1.9 },
  // Beside the stacked turf, near the cart
  { ...at(1.9, -5.4), heading: -1.1 },
]

/** True inside the fold, or nearer its fence than the cat goes */
export function inFold(p: Pt): boolean {
  const [lx, lz] = [p.x - FX, p.z - FZ]
  return lx > PEN.x0 - CLEAR && lx < PEN.x1 + CLEAR && lz > PEN.z0 - CLEAR && lz < PEN.z1 + CLEAR
}

/**
 * Where a step towards `to` may end by the cat's own rules: round the dog's doorstep at a distance, and never in the
 * sheep fold. Walls and water are somebody else's business (colliders.ts).
 */
export function yardStep(from: Pt, to: Pt): Pt {
  let { x, z } = to
  const [dx, dz] = [x - DOG.x, z - DOG.z]
  const near = Math.hypot(dx, dz)
  if (near < SHY) {
    // Out to the edge of the ring, which carries it round
    const k = SHY / Math.max(near, 1e-3)
    x = DOG.x + (near < 1e-3 ? -SHY : dx * k)
    z = DOG.z + dz * k
  }
  if (!inFold({ x, z })) return { x, z }
  // Along the fence rather than through it
  if (!inFold({ x: from.x, z })) return { x: from.x, z }
  if (!inFold({ x, z: from.z })) return { x, z: from.z }
  return { x: from.x, z: from.z }
}

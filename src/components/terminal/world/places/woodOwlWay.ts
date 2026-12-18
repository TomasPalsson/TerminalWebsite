import type * as THREE from 'three'
import type { Perch, Tree } from './woodLayout'
import { SPRUCE_H, SPRUCE_SHAPES } from './woodSpruce'

/** A tree as something to fly round: a cone from its widest boughs near the ground to its top */
export type Crown = { x: number; z: number; foot: number; top: number; reach: number }
/** How an owl gets from one perch to another: how high it arches over the straight line, and how far it bows out to its left of it */
export type Way = { rise: number; bow: number }

/** Air an owl wants between its wing tips and a tree: half its span and a little */
const BERTH = 1.1
/** What a metre of bowing sideways costs against a metre of climbing: an owl would sooner go round than up */
const SIDEWAYS = 0.7
const RISES = [0, 0.8, 1.6, 2.4, 3.2, 4.2, 5.5, 7]
const BOWS = [0, 1.5, -1.5, 3, -3, 4.5, -4.5, 6, -6]

const ease = (u: number) => u * u * (3 - 2 * u)

/** The spruces of a wood as cones; birches and bushes are thin or low enough to be flown through or over */
export function crownsOf(trees: readonly Tree[], ground: (x: number, z: number) => number): Crown[] {
  return trees
    .filter((tree) => tree.kind === 'spruce')
    .map((tree) => {
      const foot = ground(tree.x, tree.z)
      return { x: tree.x, z: tree.z, foot, top: foot + SPRUCE_H * tree.sy, reach: SPRUCE_SHAPES[tree.variant % SPRUCE_SHAPES.length].reach * tree.sxz }
    })
}

/** The arch an owl flies with nothing in its way: higher the further it has to go */
export const plainRise = (from: Perch, to: Perch) => 1.2 + Math.hypot(to.x - from.x, to.z - from.z) * 0.05

/**
 * Where the owl is at share `u` of its flight's time. It drops off the branch, climbs, and comes down onto the other;
 * a bow carries it out to the side in the middle and brings it back in line with the perch at either end.
 */
export function wayAt(from: Perch, to: Perch, way: Way, u: number, out: THREE.Vector3): THREE.Vector3 {
  const e = ease(u)
  const [dx, dz] = [to.x - from.x, to.z - from.z]
  const far = Math.hypot(dx, dz) || 1
  const side = way.bow * Math.sin(Math.PI * e) ** 2
  const arch = Math.sin(Math.PI * u) * way.rise - Math.sin(Math.min(1, u * 5) * Math.PI) * 0.45
  // Its left, flying from the one to the other
  return out.set(from.x + dx * e + (dz / far) * side, from.y + (to.y - from.y) * e + arch, from.z + dz * e - (dx / far) * side)
}

/** Within this many metres of a perch the owl is among the boughs next to its own tree, and takes what room there is */
const AMONG = 4

/**
 * The nearest the flight comes to any crown, metres. Close to either perch less room is asked for, none at all on
 * the perch itself: what comes back there is the room there is and the room not asked for.
 */
export function berth(from: Perch, to: Perch, way: Way, crowns: readonly Crown[], spot: THREE.Vector3): number {
  let least = Infinity
  for (let i = 1; i < 40; i++) {
    wayAt(from, to, way, i / 40, spot)
    const out = Math.min(Math.hypot(spot.x - from.x, spot.z - from.z), Math.hypot(spot.x - to.x, spot.z - to.z))
    const spared = BERTH * (1 - Math.min(1, out / AMONG))
    for (const crown of crowns) {
      const off = Math.hypot(spot.x - crown.x, spot.z - crown.z)
      const wide = crown.reach * Math.min(1, Math.max(0, (crown.top - spot.y) / (crown.top - crown.foot)))
      least = Math.min(least, (spot.y > crown.top ? Math.hypot(off, spot.y - crown.top) : off - wide) + spared)
    }
  }
  return least
}

/** The least trouble that clears every tree: a gentle arc up and over, or out and round; the widest berth there is when nothing clears them all */
export function clearWay(from: Perch, to: Perch, crowns: readonly Crown[], spot: THREE.Vector3): Way {
  const plain = plainRise(from, to)
  let [best, cost, widest, room] = [{ rise: plain, bow: 0 }, Infinity, { rise: plain, bow: 0 }, -Infinity]
  for (const more of RISES) {
    for (const bow of BOWS) {
      const way = { rise: plain + more, bow }
      const gap = berth(from, to, way, crowns, spot)
      const price = more + Math.abs(bow) * SIDEWAYS
      if (gap >= BERTH && price < cost) [best, cost] = [way, price]
      if (gap > room) [widest, room] = [way, gap]
    }
  }
  return cost < Infinity ? best : widest
}

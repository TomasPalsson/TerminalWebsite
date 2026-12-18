import { PLACES, SEA_LEVEL, groundAt, shoreAt, slopeAt } from '../terrain'
import { SITE as CHURCH } from './churchLayout'
import { atFoss } from './fossLayout'
import { atGeyser } from './geyserLayout'

/**
 * Where ptarmigans can be: open snow, away from everything people have built, the wood, the ice and the ways between
 * places. The covey asks this where it may feed, and where to fly to when it is put up.
 */

export type Spot = { x: number; z: number }
/** What the covey needs to know of the land; the tests hand it a flat one */
export type Ground = { height: (x: number, z: number) => number; open: (x: number, z: number) => boolean; clear: (x: number, z: number) => boolean }

/** Where they are found first: on the slope a few steps north of the way from the cabin to the star hill */
export const FIRST: Spot = { x: -19.5, z: 10.5 }
/** How far they fly when put up */
export const HOP = { near: 25, far: 40 }

/** The wood, as an ellipse round its trees */
const WOOD = { x: 60, z: 51, rx: 34, rz: 36 }
const PLACE_LIST = Object.values(PLACES)
/** The turf church is no place on the map, but it stands in the open all the same: this far from its middle is its yard and wall */
const CHURCHYARD = 8.5
const WAYS = PLACE_LIST.filter((p) => p !== PLACES.cabin)
/** Closer to a way from the cabin than this and somebody would walk through them without leaving it */
const OFF_THE_WAY = 4

const inWood = (x: number, z: number) => Math.hypot((x - WOOD.x) / WOOD.rx, (z - WOOD.z) / WOOD.rz) < 1

function fromWay(x: number, z: number, to: Spot): number {
  const [ax, az] = [PLACES.cabin.x, PLACES.cabin.z]
  const [dx, dz] = [to.x - ax, to.z - az]
  const t = Math.min(1, Math.max(0, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz)))
  return Math.hypot(x - (ax + dx * t), z - (az + dz * t))
}

/** Nothing stands here that a low-flying bird would hit: no house, no tree */
export function clearAir(x: number, z: number): boolean {
  if (inWood(x, z) || Math.hypot(x - CHURCH.x, z - CHURCH.z) < CHURCHYARD) return false
  // Nor the waterfall and the geyser, which are no places on the map either
  if (atFoss(x, z, 3) || atGeyser(x, z, 3)) return false
  return PLACE_LIST.every((p) => Math.hypot(x - p.x, z - p.z) > p.r + 3)
}

/** Snow to stand on: dry land well up from the shore, not steep, off every place, way, wood and sledge run */
export function openSnow(x: number, z: number): boolean {
  if (Math.hypot(x, z) > 96 || !clearAir(x, z)) return false
  if (groundAt(x, z) < SEA_LEVEL + 3 || z < shoreAt(x) + 12) return false
  if (PLACE_LIST.some((p) => Math.hypot(x - p.x, z - p.z) < p.r * 1.3 + 5)) return false
  if (WAYS.some((p) => fromWay(x, z, p) < OFF_THE_WAY)) return false
  const hill = PLACES.sledhill
  if (Math.hypot(x - hill.x, z - hill.z) < 36 && (z < hill.z + 4 || x > hill.x - 4)) return false
  const [sx, sz] = slopeAt(x, z)
  return Math.hypot(sx, sz) < 0.4
}

/** The land as it is */
export const LAND: Ground = { height: groundAt, open: openSnow, clear: clearAir }

/** Room for a whole covey: open at the middle and a couple of steps to every side */
function roomy(ground: Ground, x: number, z: number): boolean {
  if (!ground.open(x, z)) return false
  for (let k = 0; k < 4; k++) if (!ground.open(x + Math.sin(k * 1.571) * 2.5, z + Math.cos(k * 1.571) * 2.5)) return false
  return true
}

/** Nothing in the way of a straight low flight from one spot to another */
function flyable(ground: Ground, from: Spot, to: Spot): boolean {
  for (let k = 1; k < 8; k++) if (!ground.clear(from.x + ((to.x - from.x) * k) / 8, from.z + ((to.z - from.z) * k) / 8)) return false
  return true
}

/**
 * Where a covey at `from` flies when `eye` puts it up: open snow 25 to 40 m off with a clear flight to it, as nearly
 * straight away from whoever came as the land allows. `random` (0..1) varies which way and how far. With nowhere at
 * all to go, which the land never does to them, they come down where they went up.
 */
export function chooseSite(from: Spot, eye: Spot, random: () => number, ground: Ground = LAND): Spot {
  const away = Math.atan2(from.x - eye.x, from.z - eye.z) + (random() - 0.5) * 0.7
  const far = HOP.near + 2 + random() * (HOP.far - HOP.near - 4)
  for (let k = 0; k < 24; k++) {
    // Fans out to either side of straight away, and tries a little nearer and further each time round
    const a = away + (k % 2 ? 1 : -1) * Math.ceil(k / 2) * 0.26
    for (const d of [far, HOP.near + 1, HOP.far - 1]) {
      const to = { x: from.x + Math.sin(a) * d, z: from.z + Math.cos(a) * d }
      if (roomy(ground, to.x, to.z) && flyable(ground, from, to)) return to
    }
  }
  return { x: from.x, z: from.z }
}

import { PLACES, groundAt } from '../terrain'
import { OVERHANG, STOVE, X_OUT, Z_NORTH, Z_SOUTH, roofY } from './cabinDims'
import { FACING, NAVE, toWorld } from './churchLayout'
import { spot as byFire } from './campfireSet'
import { FX, FZ, HOUSE, roofAt } from './farmLayout'
import type { Build } from './yuleFigure'
import type { Motion } from './yulePose'
import { LADS, type Lad } from './yuleCalendar'

/**
 * Where each of the thirteen is found on his day, what he is up to there and what he ducks behind. Headings are
 * radians from +z (south) towards +x (east), as everywhere outdoors.
 */
export type Pt = { x: number; z: number }
/** A corner to squat in, and the point to run round by so as not to go through the wall */
export type Corner = Pt & { via: Pt }
/** Something to hide behind: a round thing that he keeps between himself and the walker, or corners of a building */
export type Cover = { kind: 'round'; x: number; z: number; r: number; /** A drift of snow is heaped here for him */ mound?: boolean } | { kind: 'corners'; spots: Corner[] }
/** What he stands on, when it is not the ground */
export type Perch = 'cabinRoof' | 'farmRoof'

export type LadPlan = {
  name: Lad
  /** What his name means, for whoever reads the code */
  means: string
  build: Build
  size: number
  spot: Pt
  facing: number
  motion: Motion
  cover: Cover
  /** He paces: this far either side of his spot, there and back in so many seconds */
  beat?: { dx: number; dz: number; seconds: number }
  perch?: Perch
  /** Metres he drops out of sight when he squats on a roof: down the far slope */
  sink?: number
  /** Metres of drifted snow or doorstep under him where he stands, over the ground itself */
  lift?: number
  /** He follows instead of hiding (the last of them) */
  trails?: boolean
}

const [EAST, WEST, NORTH] = [Math.PI / 2, -Math.PI / 2, Math.PI]
/** Undyed wool in the colours sheep come in, and caps in what moss, lichen, woad and birch bark give */
const [GREY, BROWN, DUN, DARK] = ['#7d776c', '#6b5743', '#8c8068', '#69635b']
const [PEAT, MOSS, WOAD, LICHEN, BARK] = ['#4f3d33', '#56683a', '#3e5873', '#a9893a', '#7b5b3c']
const lad = (coat: string, cap: string, more: Partial<Build> = {}): Build => ({ tall: 1, girth: 1, nose: 1, eyes: 1, beard: 1, coat, cap, ...more })

const farm = (lx: number, lz: number): Pt => ({ x: FX + lx, z: FZ + lz })
const fire = (angle: number, r: number): Pt => ({ x: PLACES.campfire.x + byFire(angle, r)[0], z: PLACES.campfire.z + byFire(angle, r)[2] })
const mound = (x: number, z: number): Cover => ({ kind: 'round', x, z, r: 0.55, mound: true })
/** The church door, in the church's own frame */
const DOOR_Z = NAVE.l / 2
const churchSide = (side: number): Corner => ({ ...toWorld(side * 3.75, 1.0), via: toWorld(side * 3.6, DOOR_Z + 0.9) })

export const PLANS: Record<Lad, LadPlan> = {
  Stekkjarstaur: {
    name: 'Stekkjarstaur', means: 'Sheep-cote Clod: stiff peg legs, after the ewes', build: lad(GREY, MOSS, { beard: 1.1 }), size: 1.06,
    spot: farm(-11.9, 1.3), facing: 0, motion: 'stiff', beat: { dx: 0, dz: 1.9, seconds: 11 }, cover: mound(FX - 14, FZ + 4.9),
  },
  Giljagaur: {
    name: 'Giljagaur', means: 'Gully Gawk: steals the froth off the milk', build: lad(BROWN, WOAD, { girth: 0.9 }), size: 1.1,
    spot: farm(3.25, -3.9), facing: EAST, motion: 'froth', cover: { kind: 'round', x: FX + 2.5, z: FZ - 7.4, r: 1.3 },
  },
  Stúfur: {
    name: 'Stúfur', means: 'Stubby: the short one, scrapes the pans', build: lad(DUN, PEAT, { girth: 1.12, beard: 0.8 }), size: 0.7,
    spot: fire(0.85, 3.7), facing: 0.85 + NORTH, motion: 'pan', cover: { kind: 'round', ...fire(-2.38, 3.05), r: 0.8 },
  },
  Þvörusleikir: {
    name: 'Þvörusleikir', means: 'Spoon-licker: thin as his spoon', build: lad(DARK, LICHEN, { girth: 0.8, beard: 1.15 }), size: 1.1,
    spot: { x: X_OUT + 1.0, z: 2.9 }, facing: 0.9, motion: 'lick', cover: mound(6.9, 0.2),
  },
  Pottaskefill: {
    name: 'Pottaskefill', means: 'Pot-scraper', build: lad(BROWN, BARK), size: 1,
    spot: fire(-0.75, 3.7), facing: -0.75 + NORTH, motion: 'scrape', cover: { kind: 'round', ...fire(-2.38, 3.05), r: 0.8 },
  },
  Askasleikir: {
    name: 'Askasleikir', means: 'Bowl-licker: waits for the lidded bowls to be put down', build: lad(GREY, WOAD, { beard: 0.9 }), size: 1,
    spot: { x: -X_OUT - 0.75, z: 3.3 }, facing: WEST + 0.5, motion: 'bowl', cover: mound(-6.6, 6.2),
  },
  Hurðaskellir: {
    name: 'Hurðaskellir', means: 'Door-slammer', build: lad(DUN, WOAD, { girth: 1.08 }), size: 1.05,
    spot: toWorld(0.52, DOOR_Z + 0.82), facing: FACING - 2.55, motion: 'slam', cover: { kind: 'corners', spots: [churchSide(1), churchSide(-1)] },
  },
  Skyrgámur: {
    name: 'Skyrgámur', means: 'Skyr-gobbler', build: lad(BROWN, LICHEN, { girth: 1.4, beard: 0.85 }), size: 1.04,
    spot: farm(1.6, 8.7), facing: WEST, motion: 'skyr', cover: mound(FX - 1.4, FZ + 10.6),
  },
  Bjúgnakrækir: {
    name: 'Bjúgnakrækir', means: 'Sausage-swiper: up in the rafters', build: lad(DARK, MOSS), size: 1,
    spot: farm(HOUSE.front + 0.75, HOUSE.zs[1]), facing: WEST, motion: 'gnaw', perch: 'farmRoof', sink: 0.55,
    cover: { kind: 'round', x: FX + HOUSE.front + 2.3, z: FZ + HOUSE.zs[1], r: 0.15 },
  },
  Gluggagægir: {
    name: 'Gluggagægir', means: 'Window-peeper', build: lad(GREY, BARK, { eyes: 2 }), size: 1.02,
    spot: { x: 1.3, z: Z_NORTH - 0.56 }, facing: 0, motion: 'peer', lift: 0.24, cover: mound(5.3, -2.7),
  },
  Gáttaþefur: {
    name: 'Gáttaþefur', means: 'Doorway-sniffer: a nose that finds the laufabrauð', build: lad(DUN, MOSS, { nose: 2.3 }), size: 1.04,
    spot: farm(HOUSE.front - 0.62, HOUSE.zs[1]), facing: EAST, motion: 'sniff', lift: 0.07, cover: mound(FX + 2.3, FZ + 2.6),
  },
  Ketkrókur: {
    name: 'Ketkrókur', means: 'Meat-hook: fishes the smoked lamb up the chimney', build: lad(DARK, PEAT, { beard: 1.1 }), size: 1.04,
    spot: { x: STOVE.x + 0.95, z: STOVE.z - 0.1 }, facing: WEST, motion: 'hook', perch: 'cabinRoof', cover: { kind: 'round', x: STOVE.x, z: STOVE.z, r: 0.42 },
  },
  Kertasníkir: {
    name: 'Kertasníkir', means: 'Candle-beggar: follows the children for their candles', build: lad(BROWN, MOSS, { girth: 0.95 }), size: 0.98,
    spot: { x: -4.5, z: 15.5 }, facing: NORTH, motion: 'candle', trails: true, cover: { kind: 'round', x: -4.5, z: 15.5, r: 0.1 },
  },
}

export const planOf = (name: Lad): LadPlan => PLANS[name]
export const ALL_PLANS: LadPlan[] = LADS.map(planOf)

/** Snow lies this deep on the cabin's sheet roof */
const ROOF_SNOW = 0.1

/** The height of what a lad stands on at a point */
export function floorOf(plan: LadPlan): (x: number, z: number) => number {
  if (plan.perch === 'cabinRoof') return (_x, z) => roofY(z) + ROOF_SNOW
  if (plan.perch === 'farmRoof') return (_x, z) => groundAt(plan.spot.x, plan.spot.z) + roofAt(z - plan.spot.z)
  const lift = plan.lift
  if (!lift) return groundAt
  // What he stands on at his spot is gone a stride away from it
  return (x, z) => groundAt(x, z) + lift * Math.max(0, 1 - Math.hypot(x - plan.spot.x, z - plan.spot.z) / 1.2)
}

/** Whether a point is on the cabin's roof, eaves included */
export const onCabinRoof = (x: number, z: number): boolean => Math.abs(x) < X_OUT + OVERHANG && z > Z_NORTH - OVERHANG && z < Z_SOUTH + OVERHANG

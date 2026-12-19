import { SITE as GEYSER } from './places/geyserLayout'
import { CZ as CAVE_Z } from './places/iceCaveLayout'
import { BOAT, BOAT_FLOOR, PX as PIER_X, TOP as PIER_TOP } from './places/pierLayout'
import { PLACES, type PlaceId } from './terrain'

/**
 * How a light is caught. Most are found and walked up to; a few have to be won: knocked out of a tree with a
 * snowball, taken for a ride on the sledge, thrown up by the geyser, called down by looking through the telescope,
 * cracked out of the lake's ice.
 */
export type Challenge = 'walk' | 'snowball' | 'sledge' | 'geyser' | 'stars' | 'ice'

/** One place a light can hide */
export type Spot = {
  x: number
  z: number
  /** Metres above the ground, or above `floor` where it has one */
  up: number
  hint: string
  /** Within this many metres it shows itself; beyond, only a glint now and then (see `glowAt`) */
  reveal: number
  /** How tall its folds stand while it waits, against a light in the open (1): one under something keeps low */
  squat?: number
  /** What it hangs over when that is not the ground: the pier's boards, the floor of the boat (metres, absolute) */
  floor?: number
}

export type HiddenLight = Spot & { id: PlaceId; challenge: Challenge }

/** Every light: its place, how it is won (the same wherever it hides), and where it can hide, the first hunt's spot first */
export type Hiding = { id: PlaceId; challenge: Challenge; spots: Spot[] }

const near = (place: PlaceId, dx: number, dz: number) => ({ x: PLACES[place].x + dx, z: PLACES[place].z + dz })
const spot = (at: { x: number; z: number }, up: number, reveal: number, hint: string, more: Partial<Spot> = {}): Spot => ({ ...at, up, reveal, hint, ...more })
const geyser = (angle: number, r: number) => ({ x: GEYSER.x + Math.cos(angle) * r, z: GEYSER.z + Math.sin(angle) * r })

/** Scattered pieces of the northern lights, one for every place worth the walk */
export const HIDING: Hiding[] = [
  // The first hunt's first is in sight from the door, to show how it goes: walk up to it, warmer, hot, home
  { id: 'cabin', challenge: 'walk', spots: [
    spot({ x: 6.1, z: 9.7 }, 1.2, 28, 'by the snowmen, outside the door. walk up to it'),
    spot({ x: 4.3, z: 2.6 }, 1.1, 16, 'round the corner of the cabin, past the woodpile'),
    spot({ x: -2.8, z: -1.75 }, 1.6, 16, 'behind the cabin, under the eaves'),
    spot({ x: -4.6, z: 3.4 }, 1.3, 16, 'along the cabin’s west wall, the side nobody passes'),
  ] },
  { id: 'campfire', challenge: 'walk', spots: [
    spot(near('campfire', -5, -3), 1.5, 22, 'just out of the firelight'),
    spot(near('campfire', 3, -2.5), 0.6, 16, 'by the stump, on the far side of the fire', { squat: 0.6 }),
    spot(near('campfire', 0.5, -6.5), 1.3, 18, 'out past the fire, on the side of the sea'),
    spot(near('campfire', 2.9, 1.85), 0.8, 16, 'by the ukulele, left leaning on a log by the fire', { squat: 0.7 }),
  ] },
  { id: 'spring', challenge: 'walk', spots: [
    spot(near('spring', 5, -5), 1.3, 16, 'in the steam'),
    spot(near('spring', 3.8, 2.1), 0.35, 14, 'under the bench by the pool', { squat: 0.5 }),
    spot(near('spring', -2.7, -3.6), 1.2, 16, 'in the dark behind the pool, away from the candles'),
    spot(near('spring', -2.9, 2.0), 0.5, 14, 'by the slippers left at the steps into the pool', { squat: 0.5 }),
  ] },
  // Waits high over its spot until the telescope is used within `STARGAZE` metres of it
  { id: 'telescope', challenge: 'stars', spots: [
    spot(near('telescope', -4, 3), 1.6, 80, 'up among the stars. look through the telescope'),
    spot(near('telescope', 5, -4), 1.6, 80, 'a star that was not there before, over the hill. the telescope will tell'),
    spot(near('telescope', -3, -4.5), 1.6, 80, 'the brightest star over the hill is no star. look through the telescope'),
    spot(near('telescope', 3.5, 4.5), 1.6, 80, 'a star hanging low over the hill, on the side of the lake. look through the telescope'),
  ] },
  // By the start, or beside the run where the sledge comes within `BOARD` metres with `RIDE` still to go
  { id: 'sledhill', challenge: 'sledge', spots: [
    spot(near('sledhill', 8.5, 4), 1.3, 22, 'by the sledge. it wants a ride down the hill'),
    spot(near('sledhill', 18.4, 6.5), 1.3, 20, 'half way down the sledge run. ride down past it'),
    spot(near('sledhill', 31.5, 5), 1.3, 20, 'at the foot of the sledge run. ride down to it'),
    spot(near('sledhill', 11.5, -1.5), 1.3, 20, 'by the dark rocks near the top of the sledge run. ride down past it'),
  ] },
  // Frozen in under the ice: off the swans' side, out in the middle, where the sledge run comes onto the lake, or by the swans' roost
  { id: 'lake', challenge: 'ice', spots: [
    spot(near('lake', 4, 6), 0.06, 14, 'a glow under the ice. jump on it, or throw snowballs at it.'),
    spot(near('lake', -1.5, -1.5), 0.06, 14, 'a glow under the ice, out in the middle of the lake. jump on it, or throw snowballs.'),
    spot(near('lake', -7.8, -2.1), 0.06, 14, 'a glow under the ice, where the sledge run comes onto the lake. jump on it, or throw snowballs.'),
    spot(near('lake', 4.5, -8.5), 0.06, 14, 'a glow under the ice, near where the swans sleep. jump on it, or throw snowballs.'),
  ] },
  // Up in the branches of a spruce, a few metres out from its trunk where a snowball can reach it
  { id: 'forest', challenge: 'snowball', spots: [
    spot(near('forest', 5, 4), 4.8, 22, 'caught high in the branches. knock it loose with a snowball'),
    spot(near('forest', 0.2, -4.4), 4.8, 22, 'caught in a spruce on the wood’s north side. knock it loose with a snowball'),
    spot(near('forest', -0.4, 11), 5.0, 22, 'caught in the tallest spruce, deep in the wood. knock it loose with a snowball'),
    spot(near('forest', 10.3, -2.0), 4.8, 22, 'caught in a spruce at the wood’s east edge. knock it loose with a snowball'),
  ] },
  { id: 'elfrock', challenge: 'walk', spots: [
    spot(near('elfrock', 4.8, 1.5), 1.0, 14, 'behind the elves’ house'),
    spot(near('elfrock', -3.0, 3.5), 1.0, 14, 'under the birch on the south side of the elf rock'),
    spot(near('elfrock', 0.7, -2.1), 0.45, 12, 'low by the elves’ little green door', { squat: 0.5 }),
    spot(near('elfrock', -4.0, -3.4), 1.0, 14, 'among the elves’ lanterns, on the north-west side of the rock'),
  ] },
  // The farm's fell into the geyser on the flat east of it: in the pool, down an overflow, in its steam, or by its sign
  { id: 'farm', challenge: 'geyser', spots: [
    spot(GEYSER, 0.6, 20, 'deep in the geyser’s pool. wait by it, and it will blow.'),
    spot(geyser(0.6, 3.6), 0.25, 18, 'washed down the geyser’s overflow. wait by it, and it will blow.', { squat: 0.5 }),
    spot(geyser(-0.7, 4.6), 1.8, 20, 'in the geyser’s steam, on the side away from the farm. wait by it, and it will blow.'),
    spot(geyser(Math.PI, 5.2), 0.9, 20, 'at the foot of the geyser’s mound, by its sign. wait by it, and it will blow.'),
  ] },
  // Deep in the ice cave over the crystals, low by its pool, outside at the foot of the frozen waterfall (north of the
  // shoulder of rock below the cave's mouth, and high enough to stand clear of the slope), or in the cave's mouth
  { id: 'cave', challenge: 'walk', spots: [
    spot({ x: 79.0, z: CAVE_Z - 0.3 }, 2.6, 12, 'deep inside, past the pool, over the crystals', { squat: 0.5 }),
    spot({ x: 74.3, z: CAVE_Z - 1.4 }, 0.6, 12, 'in the ice cave, low by the pool, under the lantern', { squat: 0.5 }),
    spot({ x: 69.2, z: -27.2 }, 1.6, 12, 'at the foot of the frozen waterfall by the cave'),
    spot({ x: 72.0, z: CAVE_Z + 1.0 }, 1.5, 12, 'in the mouth of the ice cave, under the icicles'),
  ] },
  // Under the land end of the pier at the waterline (look under the boards from the beach), in the boat, at the far end, by the bell
  { id: 'pier', challenge: 'walk', spots: [
    spot({ x: PIER_X + 0.8, z: -32.8 }, 0.3, 12, 'under the boards, at the water’s edge', { squat: 0.4 }),
    spot(BOAT, 0.45, 12, 'down in the rowing boat, moored by the pier', { squat: 0.5, floor: BOAT_FLOOR }),
    spot({ x: PIER_X + 0.4, z: -59.6 }, 1.0, 12, 'out at the very end of the pier, by the rod', { floor: PIER_TOP }),
    spot({ x: PIER_X + 0.5, z: -40.3 }, 1.2, 12, 'by the ship’s bell, near the land end of the pier', { floor: PIER_TOP }),
  ] },
  { id: 'lighthouse', challenge: 'walk', spots: [
    spot(near('lighthouse', 6, 5), 1.5, 16, 'in the lighthouse’s shadow'),
    spot(near('lighthouse', 4.2, -6.9), 1.2, 16, 'behind the keeper’s hut, on the sea side'),
    spot(near('lighthouse', -0.3, 2.8), 0.9, 14, 'under the foghorn’s mouth, at the foot of the tower'),
    spot(near('lighthouse', -4.5, -1.0), 1.3, 16, 'on the far side of the tower from the hut, inside the ring of boulders'),
  ] },
]

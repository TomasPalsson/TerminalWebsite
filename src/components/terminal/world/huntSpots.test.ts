import { describe, expect, it } from 'vitest'
import type { Solid } from './colliders'
import { HIDING, type Challenge, type Spot } from './huntSpots'
import { onIce } from './ice'
import { COVERING_SEEDS, HIDDEN_LIGHTS, LATER, layoutOf } from './lightHunt'
import { X_OUT, Z_NORTH, Z_SOUTH } from './places/cabinDims'
import { SITE as GEYSER, SOLIDS as GEYSER_SOLIDS } from './places/geyserLayout'
import { SOLIDS as CAVE_SOLIDS } from './places/iceCaveLayout'
import { DECKS, SOLIDS as PIER_SOLIDS } from './places/pierLayout'
import { furnitureSolids } from './places/springShape'
import { layoutWood } from './places/woodLayout'
import { SEEDS } from './huntRecord'
import { SLEDGE_TOP, Sledge } from './sledge'
import { PLACES, SEA_LEVEL, WORLD_RADIUS, groundAt } from './terrain'
import { BOARD, BOARD_WIDE, CATCH, REACH_UP, RIDE, STAMP, STARGAZE } from './wispRules'

/** Eye height of the walker over what it stands on (`arena.ts`) */
const EYE = 1.62
/** How near a light of each kind has to be come to, or how near what wins it reaches: no other light may be closer */
const REACH: Record<Challenge, number> = { walk: CATCH, snowball: 1.3, ice: STAMP, geyser: 2, stars: STARGAZE, sledge: BOARD_WIDE }

const flat = (a: { x: number; z: number }, b: { x: number; z: number }) => Math.hypot(a.x - b.x, a.z - b.z)

function inside(solid: Solid, x: number, z: number): boolean {
  if ('r' in solid) return Math.hypot(x - solid.x, z - solid.z) < solid.r
  const [c, s] = [Math.cos(solid.turn ?? 0), Math.sin(solid.turn ?? 0)]
  const [u, v] = [(x - solid.x) * c - (z - solid.z) * s, (x - solid.x) * s + (z - solid.z) * c]
  return Math.abs(u) < solid.w / 2 && Math.abs(v) < solid.d / 2
}

/** What is known to stand where a light could be put by mistake: the cabin, the pier's things, the ice cave's walls, the spring's furniture */
const SOLIDS: Solid[] = [
  { x: 0, z: (Z_NORTH + Z_SOUTH) / 2, w: 2 * X_OUT, d: Z_SOUTH - Z_NORTH },
  ...PIER_SOLIDS,
  ...CAVE_SOLIDS,
  ...furnitureSolids(),
]

/** What feet stand on under a spot: the pier's boards or the boat where it has a floor, else the ground */
function standing(spot: Spot): number {
  if (spot.floor === undefined) return groundAt(spot.x, spot.z)
  const deck = DECKS.find((d) => d.top === spot.floor && Math.abs(spot.x - d.x) < d.w / 2 && Math.abs(spot.z - d.z) < d.d / 2)
  return deck ? deck.top : NaN
}

/** The sledge's way down from the top when it is not steered, a point every twentieth of a second */
function run(): { x: number; z: number }[] {
  const sledge = new Sledge(SLEDGE_TOP.x, SLEDGE_TOP.z, SLEDGE_TOP.yaw)
  const way = [{ x: sledge.x, z: sledge.z }]
  for (let i = 0; i < 4000 && sledge.step(0.05, 0); i++) way.push({ x: sledge.x, z: sledge.z })
  return way
}

/** Metres the sledge still rides after it first comes within `BOARD` of a spot (0: it never does) */
function rideLeft(way: { x: number; z: number }[], at: { x: number; z: number }): number {
  const from = way.findIndex((p) => flat(p, at) < BOARD - 1)
  if (from < 0) return 0
  return way.slice(from + 1).reduce((sum, p, i) => sum + flat(p, way[from + i]), 0)
}

const every = HIDING.flatMap(({ id, challenge, spots }) => spots.map((spot, n) => ({ id, challenge, spot, n })))

describe('where the lights can hide', () => {
  it('gives each of the twelve the first hunt’s spot and three more, each with its own hint', () => {
    expect(HIDING.map((h) => h.id).sort()).toEqual(Object.keys(PLACES).sort())
    HIDING.forEach(({ id, spots }) => {
      expect(spots, id).toHaveLength(1 + LATER)
      expect(new Set(spots.map((s) => s.hint)).size, id).toBe(1 + LATER)
      spots.forEach((s) => expect(s.hint.length, id).toBeGreaterThan(5))
      // Somewhere else, not a step aside
      spots.forEach((a, i) => spots.slice(i + 1).forEach((b) => expect(flat(a, b), id).toBeGreaterThan(3)))
    })
  })

  it('puts every spot on ground that can be walked, a light that is walked up to within reach of the eyes', () => {
    every.forEach(({ id, challenge, spot, n }) => {
      const floor = standing(spot)
      const name = `${id} ${n}`
      expect(floor, name).toBeGreaterThan(SEA_LEVEL - 0.25)
      expect(Math.hypot(spot.x, spot.z), name).toBeLessThan(WORLD_RADIUS - 22)
      expect(spot.up, name).toBeGreaterThanOrEqual(0)
      if (challenge === 'walk') expect(Math.abs(spot.up - EYE), name).toBeLessThan(REACH_UP)
      if (challenge === 'walk') SOLIDS.forEach((solid) => expect(inside(solid, spot.x, spot.z), name).toBe(false))
    })
  })

  it('keeps each kind of challenge where it belongs: in a spruce, under the ice, at the geyser, by the run, over star hill', () => {
    const trees = layoutWood().trees.filter((t) => t.kind === 'spruce')
    const way = run()
    every.forEach(({ id, challenge, spot, n }) => {
      const name = `${id} ${n}`
      if (challenge === 'ice') expect(onIce(spot.x, spot.z), name).toBe(true)
      if (challenge === 'geyser') expect(flat(spot, GEYSER), name).toBeLessThan(6)
      if (challenge === 'stars') expect(flat(spot, PLACES.telescope), name).toBeLessThan(STARGAZE - 5)
      if (challenge === 'sledge') expect(rideLeft(way, spot), name).toBeGreaterThan(RIDE + 6)
      if (challenge !== 'snowball') return
      const trunk = Math.min(...trees.map((t) => flat(t, spot)))
      expect(spot.up, name).toBeGreaterThan(4)
      expect(trunk, name).toBeGreaterThan(1.5)
      expect(trunk, name).toBeLessThan(4)
    })
  })

  it('keeps the geyser’s later lights out of its scalding pool', () => {
    every.filter((s) => s.challenge === 'geyser' && s.n > 0).forEach(({ spot }) => expect(inside(GEYSER_SOLIDS[0], spot.x, spot.z)).toBe(false))
  })

  it('never puts two lights so close that winning one wins the other', () => {
    every.forEach((a) =>
      every.filter((b) => b.id !== a.id).forEach((b) => expect(flat(a.spot, b.spot), `${a.id} ${a.n} / ${b.id} ${b.n}`).toBeGreaterThan(Math.max(REACH[a.challenge], REACH[b.challenge])))
    )
  })

  it('hides: none shows itself from further than a short walk, but the star and the first hunt’s first by the door', () => {
    every.filter(({ id, n }) => id !== 'telescope' && !(id === 'cabin' && n === 0)).forEach(({ id, spot }) => expect(spot.reveal, id).toBeLessThanOrEqual(22))
  })
})

describe('a hunt’s layout', () => {
  it('is the first spots on the first hunt, the same as ever', () => {
    expect(layoutOf(null)).toEqual(HIDING.map(({ id, challenge, spots }) => ({ id, challenge, ...spots[0] })))
    expect(HIDDEN_LIGHTS).toEqual(layoutOf(null))
  })

  it('is one of the later spots of each light on a later hunt, and the covering seeds between them use every one', () => {
    const laid = COVERING_SEEDS.map(layoutOf)
    COVERING_SEEDS.forEach((seed) => expect(seed).toBeLessThanOrEqual(SEEDS))
    HIDING.forEach(({ id, spots }, i) => {
      expect(laid.map((l) => l[i].hint).sort(), id).toEqual(spots.slice(1).map((s) => s.hint).sort())
      expect(new Set(laid.map((l) => l[i].x)).size, id).toBe(LATER)
      laid.forEach((l) => expect(l[i].id).toBe(id))
    })
    expect(layoutOf(COVERING_SEEDS[0])).toEqual(laid[0])
  })

  it('never puts a light back in its first hunt’s spot, whatever the seed, and every seed up to the last is a layout', () => {
    for (let seed = 1; seed <= SEEDS; seed += 997) {
      layoutOf(seed).forEach((l, i) => expect(HIDING[i].spots.slice(1).map((s) => s.hint), `${seed} ${l.id}`).toContain(l.hint))
    }
    layoutOf(SEEDS).forEach((l, i) => expect(l.hint).toBe(HIDING[i].spots[LATER].hint))
  })
})

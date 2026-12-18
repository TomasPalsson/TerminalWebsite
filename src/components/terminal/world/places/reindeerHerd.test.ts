import { describe, expect, it } from 'vitest'
import { seededRandom } from '../../random'
import type { Ground, Spot } from './reindeerGround'
import { Deer, Herd, KEEP_FAR, KEEP_NEAR, NOTICE, SETTLE, SPREAD, TROT, WALK, paceFor, raise, steer } from './reindeerHerd'

const FLAT: Ground = { height: () => 0, open: () => true }
const HOME: Spot = { x: 0, z: 0 }
/** Open ground that ends at a shore along z = 20 */
const SHORE: Ground = { height: () => 0, open: (_x, z) => z < 20 }

const herdOn = (ground: Ground = FLAT) => new Herd(6, seededRandom(7), ground, HOME)
const run = (herd: Herd, seconds: number, visitor: (t: number) => Spot | null) => {
  for (let t = 0; t < seconds; t += 1 / 30) herd.step(1 / 30, visitor(t))
}
const farOff: Spot = { x: 0, z: -200 }

describe('how fast the herd moves off', () => {
  it('stands beyond the far line, walks just inside it and trots at the near one', () => {
    expect(paceFor(KEEP_FAR + 5)).toBe(0)
    expect(paceFor(KEEP_FAR - 0.1)).toBeGreaterThan(0.5)
    expect(paceFor(KEEP_FAR - 0.1)).toBeLessThanOrEqual(WALK)
    expect(paceFor(12.5)).toBeCloseTo(WALK, 5)
    expect(paceFor(KEEP_NEAR)).toBeCloseTo(TROT, 5)
    expect(paceFor(2)).toBeCloseTo(TROT, 5)
  })

  it('never slows as somebody comes nearer, and outpaces a walker before the near line', () => {
    for (let d = 20; d > 5; d -= 0.25) expect(paceFor(d - 0.25)).toBeGreaterThanOrEqual(paceFor(d))
    expect(paceFor(KEEP_NEAR + 0.5)).toBeGreaterThan(3.1)
  })

  it('keeps going a little past the line once it is on the move', () => {
    expect(paceFor(KEEP_FAR + 1, true)).toBeGreaterThan(0)
    expect(paceFor(KEEP_FAR + 1, false)).toBe(0)
    expect(paceFor(KEEP_FAR + 3, true)).toBe(0)
  })
})

describe('which way the herd goes', () => {
  it('goes straight where it wishes over open ground', () => {
    expect(steer(HOME, 1.2, 1.2, FLAT)).toBeCloseTo(1.2, 5)
  })

  it('turns along a shore rather than into it', () => {
    const way = steer({ x: 0, z: 17 }, 0, 0, SHORE)
    expect(Math.cos(way)).toBeLessThan(0.5)
    expect(SHORE.open(Math.sin(way) * 5, 17 + Math.cos(way) * 5)).toBe(true)
  })
})

describe('a herd of reindeer', () => {
  it('starts spread about its home, each on a patch of its own', () => {
    const herd = herdOn()
    expect(herd.deer).toHaveLength(6)
    herd.deer.forEach((a, i) => {
      expect(Math.hypot(a.x, a.z)).toBeLessThanOrEqual(SPREAD + 1e-6)
      for (const b of herd.deer.slice(i + 1)) expect(Math.hypot(a.x - b.x, a.z - b.z)).toBeGreaterThan(2)
    })
  })

  it('grazes, scrapes and looks about when nobody is near, without straying', () => {
    const herd = herdOn()
    const seen = new Set<string>()
    let scraped = 0
    for (let t = 0; t < 120; t += 1 / 30) {
      herd.step(1 / 30, farOff)
      for (const deer of herd.deer) {
        seen.add(deer.doing)
        scraped = Math.max(scraped, deer.scrape)
      }
    }
    expect(herd.mood).toBe('calm')
    expect([...seen].sort()).toEqual(['graze', 'look', 'scrape', 'shift'])
    expect(scraped).toBeGreaterThan(0.9)
    for (const deer of herd.deer) expect(Math.hypot(deer.x, deer.z)).toBeLessThan(SPREAD + 2)
  })

  it('lifts every head and watches somebody who comes within sight', () => {
    const herd = herdOn()
    run(herd, 4, (t) => ({ x: 0, z: -40 + t * 4 }))
    run(herd, 3, (t) => ({ x: 0, z: -24 + t * 0.6 }))
    expect(herd.mood).toBe('wary')
    for (const deer of herd.deer) {
      expect(deer.head).toBeGreaterThan(0.9)
      expect(deer.speed).toBeLessThan(0.95)
    }
  })

  it('puts its heads down again when whoever it is keeps still', () => {
    const herd = herdOn()
    run(herd, 5, (t) => ({ x: 0, z: -42 + t * 4 }))
    expect(herd.mood).toBe('wary')
    run(herd, SETTLE + 8, () => ({ x: 0, z: -22 }))
    expect(herd.mood).toBe('calm')
    expect(Math.min(...herd.deer.map((deer) => deer.head))).toBeLessThan(0.2)
  })

  it('moves off as a herd and keeps out of reach of a walker who follows', () => {
    const herd = herdOn()
    const walker = { x: 0, z: -40 }
    let closest = Infinity
    for (let t = 0; t < 60; t += 1 / 30) {
      // Straight at the middle of the herd, at a walker's pace
      const [dx, dz] = [herd.site.x - walker.x, herd.site.z - walker.z]
      const d = Math.hypot(dx, dz)
      walker.x += (dx / d) * 3.1 * (1 / 30)
      walker.z += (dz / d) * 3.1 * (1 / 30)
      herd.step(1 / 30, walker)
      closest = Math.min(closest, herd.distanceTo(walker))
    }
    expect(closest).toBeGreaterThan(KEEP_NEAR - 2.5)
    expect(herd.distanceTo(walker)).toBeLessThan(NOTICE)
    expect(herd.events.some((e) => e.kind === 'grunt')).toBe(true)
    // Still one herd at the end of it
    const [mx, mz] = [herd.site.x, herd.site.z]
    for (const deer of herd.deer) expect(Math.hypot(deer.x - mx, deer.z - mz)).toBeLessThan(SPREAD + 6)
  })

  it('walks before it trots', () => {
    const herd = herdOn()
    run(herd, 30, (t) => ({ x: 0, z: Math.min(-13.5 - SPREAD, -40 + t * 2) }))
    const fastest = Math.max(...herd.deer.map((deer) => deer.speed))
    expect(herd.pace).toBeLessThan(WALK + 0.2)
    expect(fastest).toBeLessThan(2.6)
  })

  it('stops, watches and settles once it is left alone, then goes home', () => {
    const herd = herdOn()
    run(herd, 20, (t) => ({ x: 0, z: -40 + t * 3 }))
    expect(Math.hypot(herd.site.x, herd.site.z)).toBeGreaterThan(8)
    run(herd, 30, () => farOff)
    expect(herd.mood).toBe('calm')
    expect(herd.pace).toBeLessThan(0.05)
    run(herd, 150, () => farOff)
    expect(Math.hypot(herd.site.x, herd.site.z)).toBeLessThan(3)
    expect(herd.mood).toBe('calm')
  })

  it('never sets a hoof on ground that is not open, however it is driven', () => {
    const herd = herdOn(SHORE)
    const walker = { x: 0, z: -30 }
    for (let t = 0; t < 90; t += 1 / 30) {
      const [dx, dz] = [herd.site.x - walker.x, herd.site.z - walker.z]
      const d = Math.hypot(dx, dz)
      walker.x += (dx / d) * 3.1 * (1 / 30)
      walker.z += (dz / d) * 3.1 * (1 / 30)
      herd.step(1 / 30, walker)
      for (const deer of herd.deer) expect(SHORE.open(deer.x, deer.z)).toBe(true)
    }
  })
})

describe('a reindeer\u2019s head coming up', () => {
  const lift = (dt: number, seconds: number) => {
    const deer = new Deer(0, 0, 0, 0, seededRandom(3))
    deer.head = 0
    const seen: number[] = []
    for (let t = 0; t < seconds - 1e-9; t += dt) {
      raise(deer, 1, dt)
      seen.push(deer.head)
    }
    return seen
  }

  it('is set moving gently and takes about 0.8 s, never snapping up or swinging past', () => {
    const seen = lift(1 / 60, 2)
    // A tenth of a second in it has hardly begun; a third of a second in it is not yet half way
    expect(seen[5]).toBeLessThan(0.1)
    expect(seen[19]).toBeLessThan(0.5)
    expect(seen[47]).toBeGreaterThan(0.88)
    expect(Math.max(...seen)).toBeLessThanOrEqual(1)
    for (let i = 1; i < seen.length; i++) expect(seen[i]).toBeGreaterThanOrEqual(seen[i - 1])
  })

  it('ends in the same place whether the frames are short or long', () => {
    expect(lift(0.1, 0.8).at(-1)).toBeCloseTo(lift(1 / 60, 0.8).at(-1) ?? 0, 2)
  })
})

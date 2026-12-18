import { describe, expect, it } from 'vitest'
import { SEA_LEVEL, groundAt } from '../terrain'
import { isHen, plumage } from './whaleDuckLook'
import { DIVE_RADIUS, makeDucks, stepDuck } from './whaleDucks'
import { BOX } from './whaleSchedule'
import { arrivesAfter, hearing, songPlan } from './whaleSound'
import { WATERS } from './whaleSpray'

const FAR = { x: 0, z: 40 }

describe('eiders', () => {
  it('float in water deep enough to swim in, close to the beach', () => {
    for (const d of makeDucks()) {
      expect(groundAt(d.x, d.z)).toBeLessThan(SEA_LEVEL - 0.4)
      expect(d.state).toBe('float')
    }
  })

  it('dive when somebody comes near, and come up again only once they have gone', () => {
    const [duck] = makeDucks(3)
    const here = { x: duck.x, z: duck.z + DIVE_RADIUS - 2 }
    const seen: string[] = []
    for (let t = 0; t < 4; t += 0.05) {
      const did = stepDuck(duck, 0.05, here)
      if (did) seen.push(did)
    }
    expect(seen).toEqual(['dive'])
    expect(duck.depth).toBe(1)
    // Still near after a long time: stays under
    for (let t = 0; t < 30; t += 0.05) stepDuck(duck, 0.05, { x: duck.x, z: duck.z + 3 })
    expect(duck.state).toBe('under')
    for (let t = 0; t < 30; t += 0.05) if (stepDuck(duck, 0.05, FAR) === 'rise') seen.push('rise')
    expect(seen).toEqual(['dive', 'rise'])
    expect(duck.state).toBe('float')
    expect(duck.depth).toBe(0)
  })

  it('never leave the water', () => {
    const ducks = makeDucks(9)
    for (let t = 0; t < 300; t += 0.1) {
      const eye = { x: Math.sin(t * 0.2) * 20, z: -35 }
      for (const d of ducks) {
        stepDuck(d, 0.1, eye)
        expect(groundAt(d.x, d.z)).toBeLessThan(SEA_LEVEL)
      }
    }
  })
})

describe('eider plumage', () => {
  it('leaves the drakes as they are painted and turns every third bird into a brown hen', () => {
    const raft = makeDucks().map((_, i) => i)
    const hens = raft.filter(isHen)
    expect(hens.length).toBe(2)
    for (const i of raft) {
      const c = plumage(i)
      if (isHen(i)) {
        expect(c.r).toBeGreaterThan(c.g)
        expect(c.g).toBeGreaterThan(c.b)
        // The shader knows a hen by a green well under white
        expect(c.g).toBeLessThan(0.9)
      } else expect([c.r, c.g, c.b]).toEqual([1, 1, 1])
    }
  })
})

describe('whale sound', () => {
  it('arrives later the further away, and fades to nothing inland', () => {
    expect(arrivesAfter(150)).toBeGreaterThan(arrivesAfter(50))
    expect(hearing(60)).toBeGreaterThan(hearing(120))
    expect(hearing(400)).toBe(0)
  })

  it('sings long gliding moans in a low voice, one after another', () => {
    for (const seed of [1, 2, 3, 4]) {
      const song = songPlan(seed)
      expect(song.length).toBeGreaterThanOrEqual(5)
      song.forEach((m, i) => {
        expect(m.length).toBeGreaterThan(2.5)
        expect(Math.min(m.from, m.to)).toBeGreaterThanOrEqual(70)
        expect(Math.max(m.from, m.to)).toBeLessThanOrEqual(560)
        expect(m.to).not.toBe(m.from)
        if (i > 0) expect(m.at).toBeGreaterThan(song[i - 1].at)
      })
    }
  })
})

describe('the ball foam and spray are culled by', () => {
  /** The widest ring the whale throws, as the foam's shader draws it (whaleDirector.ts, whaleFoam.ts) */
  const RING = 38 * 1.25

  it('holds every eider and the widest ring from every corner of the whale\'s water', () => {
    const inside = (x: number, z: number) => Math.hypot(x - WATERS.center.x, z - WATERS.center.z) <= WATERS.radius
    for (const duck of makeDucks()) expect(inside(duck.x, duck.z)).toBe(true)
    for (const x of [BOX.x0, BOX.x1]) {
      for (const z of [BOX.z0, BOX.z1]) {
        for (let a = 0; a < 6.3; a += 0.2) expect(inside(x + Math.cos(a) * RING, z + Math.sin(a) * RING)).toBe(true)
      }
    }
  })

  it('stops short of the cabin, so nothing on the water is drawn from the door looking inland', () => {
    expect(WATERS.center.z + WATERS.radius).toBeLessThan(0)
  })
})

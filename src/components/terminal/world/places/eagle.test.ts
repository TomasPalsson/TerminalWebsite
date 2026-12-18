import { describe, expect, it } from 'vitest'
import { seededRandom } from '../../random'
import { SEA_LEVEL, groundAt, shoreAt } from '../terrain'
import { Eagle, HEED, LIMIT, NEAR, REST, YELPS, YELP_EVERY } from './eagleMind'
import { REACH, ROCK, TOP, rockGeometry, stackAt } from './eagleRock'
import { YELP } from './eagleSound'
import { SKERRY } from './sealsLayout'

describe("the eagle's rock", () => {
  it('stands in the water off the beach, out of reach, clear of the seals', () => {
    expect(groundAt(ROCK.x, ROCK.z)).toBeLessThan(SEA_LEVEL - 0.5)
    expect(shoreAt(ROCK.x) - ROCK.z).toBeGreaterThan(6)
    expect(Math.hypot(ROCK.x - SKERRY.x, ROCK.z - SKERRY.z)).toBeGreaterThan(20)
  })

  it('is level on top where the bird sits, and under water all round', () => {
    expect(stackAt(ROCK.x, ROCK.z)).toBeCloseTo(TOP, 1)
    expect(stackAt(ROCK.x + 0.1, ROCK.z + 0.35)).toBeCloseTo(TOP, 1)
    for (let a = 0; a < 6.28; a += 0.4) expect(stackAt(ROCK.x + Math.sin(a) * REACH, ROCK.z + Math.cos(a) * REACH)).toBeLessThan(-0.4)
  })

  it('is one coloured mesh of what stands out of the sea, with a ball to be culled by', () => {
    const shape = rockGeometry()
    const position = shape.attributes.position
    expect(shape.attributes.color.count).toBe(position.count)
    expect((shape.index?.count ?? 0) / 3).toBeLessThan(8000)
    let top = -Infinity
    for (let i = 0; i < position.count; i++) top = Math.max(top, position.getY(i))
    expect(top - SEA_LEVEL).toBeCloseTo(TOP, 1)
    expect(shape.boundingSphere?.radius).toBeGreaterThan(1)
  })
})

describe('the eagle', () => {
  const steps = (eagle: Eagle, seconds: number, bearing: number, far: number) => {
    let cries = 0
    for (let t = 0; t < seconds; t += 1 / 30) if (eagle.step(1 / 30, bearing, far)) cries++
    return cries
  }

  it('looks about by itself when nobody is near, never further than its neck allows, and keeps quiet', () => {
    const eagle = new Eagle(seededRandom(1))
    const seen = new Set<number>()
    let cries = 0
    for (let t = 0; t < 120; t += 1 / 30) {
      if (eagle.step(1 / 30, 0, HEED + 50)) cries++
      expect(Math.abs(eagle.turn)).toBeLessThanOrEqual(LIMIT + 1e-9)
      seen.add(Math.round(eagle.turn * 4))
    }
    expect(seen.size).toBeGreaterThan(4)
    expect(cries).toBe(0)
  })

  it('holds its head still, then snaps it round: most of the time it is not turning', () => {
    const eagle = new Eagle(seededRandom(2))
    let [still, last] = [0, eagle.turn]
    for (let t = 0; t < 60; t += 1 / 30) {
      eagle.step(1 / 30, 0, HEED + 50)
      if (eagle.turn === last) still++
      last = eagle.turn
    }
    expect(still).toBeGreaterThan(60 * 30 * 0.7)
  })

  it('keeps its eye on somebody on the beach', () => {
    const eagle = new Eagle(seededRandom(3))
    let onThem = 0
    for (let t = 0; t < 60; t += 1 / 30) {
      eagle.step(1 / 30, 0.2, 20)
      if (Math.abs(eagle.turn - (0.2 - REST)) < 0.05) onThem++
    }
    expect(onThem).toBeGreaterThan(60 * 30 * 0.5)
  })

  it('cries once when somebody comes close, throwing its head back, and not again for a while', () => {
    const eagle = new Eagle(seededRandom(4))
    steps(eagle, 30, 0, 40)
    expect(steps(eagle, 0.5, 0, NEAR - 2)).toBe(1)
    expect(eagle.cry).toBeLessThan(YELPS * YELP_EVERY)
    expect(eagle.nod).toBeLessThan(-0.2)
    expect(steps(eagle, 5, 0, NEAR - 2)).toBe(0)
    expect(eagle.nod).toBeCloseTo(0, 2)
    steps(eagle, 2, 0, 40)
    expect(steps(eagle, 2, 0, NEAR - 2)).toBe(0)
  })

  it('ducks and cries when a snowball finds it, and sits up again', () => {
    const eagle = new Eagle(seededRandom(5))
    steps(eagle, 3, 0, 60)
    eagle.startle()
    expect(eagle.duck).toBe(1)
    expect(steps(eagle, 0.2, 0, 60)).toBe(1)
    steps(eagle, 2, 0, 60)
    expect(eagle.duck).toBe(0)
  })

  it('yelps high and falling', () => {
    expect(YELP[0]).toBeGreaterThan(YELP[1])
    expect(YELP[1]).toBeGreaterThan(1200)
  })
})

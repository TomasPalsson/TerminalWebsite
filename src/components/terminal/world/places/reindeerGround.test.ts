import { describe, expect, it } from 'vitest'
import { PLACES, SEA_LEVEL, groundAt } from '../terrain'
import { HOME, openGround } from './reindeerGround'
import { SPREAD } from './reindeerHerd'
import { trodden } from './reindeerTracks'
import { seededRandom } from '../../random'

describe('where reindeer can be', () => {
  it('has them at home on open high ground with room for the whole herd', () => {
    expect(groundAt(HOME.x, HOME.z)).toBeGreaterThan(8)
    for (let a = 0; a < 6.28; a += 0.4) expect(openGround(HOME.x + Math.sin(a) * SPREAD, HOME.z + Math.cos(a) * SPREAD)).toBe(true)
  })

  it('keeps them off every place, out of the wood and out of the water', () => {
    for (const place of Object.values(PLACES)) expect(openGround(place.x, place.z)).toBe(false)
    expect(openGround(60, 51)).toBe(false)
    expect(openGround(0, -60)).toBe(false)
    for (let x = -100; x <= 100; x += 7) for (let z = -100; z <= 100; z += 7) if (openGround(x, z)) expect(groundAt(x, z)).toBeGreaterThan(SEA_LEVEL + 1)
  })

  it('leaves the horses and the ptarmigans their ground, and the walker a way round at the edge of the world', () => {
    expect(openGround(15, 34)).toBe(false)
    expect(openGround(-19.5, 10.5)).toBe(false)
    expect(openGround(0, 107)).toBe(false)
  })

  it('has trodden the snow at home, on open ground only', () => {
    const prints = trodden(HOME, seededRandom(31), openGround)
    expect(prints.length).toBeGreaterThan(100)
    for (const print of prints) {
      expect(openGround(print.x, print.z)).toBe(true)
      expect(Math.hypot(print.x - HOME.x, print.z - HOME.z)).toBeLessThan(14)
    }
  })
})

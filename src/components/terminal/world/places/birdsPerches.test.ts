import { describe, expect, it } from 'vitest'
import { SEA_LEVEL, groundAt } from '../terrain'
import { chooseRoost, gullStands, ravenRoosts } from './birdsPerches'
import { FX, FZ, PEN } from './farmLayout'
import { TOP, WIDTH, PX, Z0, Z1 } from './pierLayout'

describe('where the ravens sit', () => {
  const roosts = ravenRoosts()

  it('is on the ground or over it, never in it', () => {
    roosts.forEach((r) => expect(r.y).toBeGreaterThanOrEqual(groundAt(r.x, r.z) - 1e-6))
  })

  it('has roosts up on the houses and down in the snow, and none inside the fold', () => {
    expect(roosts.filter((r) => r.room === 0).length).toBeGreaterThanOrEqual(3)
    expect(roosts.filter((r) => r.room > 0).length).toBeGreaterThanOrEqual(3)
    const inFold = (x: number, z: number, margin: number) => x > FX + PEN.x0 - margin && x < FX + PEN.x1 + margin && z > FZ + PEN.z0 - margin && z < FZ + PEN.z1 + margin
    // Even after a hop as far as it may go
    roosts.filter((r) => r.room > 0).forEach((r) => expect(inFold(r.x, r.z, r.room + 0.3)).toBe(false))
  })

  it('keeps the two birds off the same roost, and the one that leaves off the one it left', () => {
    for (let roll = 0; roll < 1; roll += 0.07) {
      const to = chooseRoost(roosts, 2, 5, { x: 500, z: 500 }, roll)
      expect(to).not.toBe(2)
      expect(to).not.toBe(5)
      expect(roosts[to]).toBeDefined()
    }
  })

  it('goes somewhere the visitor is not, while there is such a place', () => {
    const visitor = { x: roosts[0].x - 1, z: roosts[0].z }
    for (let roll = 0; roll < 1; roll += 0.07) {
      const to = roosts[chooseRoost(roosts, 0, 4, visitor, roll)]
      expect(Math.hypot(to.x - visitor.x, to.z - visitor.z)).toBeGreaterThan(8)
    }
    const two = roosts.slice(0, 2)
    expect(chooseRoost(two, 0, -1, two[1], 0.5)).toBe(1)
  })
})

describe('where a gull stands', () => {
  it('is on top of something on the pier, over the water', () => {
    gullStands().forEach((s) => {
      expect(Math.abs(s.x - PX)).toBeLessThan(WIDTH / 2 + 0.1)
      expect(s.z).toBeLessThan(Z0)
      expect(s.z).toBeGreaterThan(Z1)
      expect(s.y).toBeGreaterThan(TOP + 0.5)
      expect(s.y).toBeGreaterThan(SEA_LEVEL)
    })
  })
})

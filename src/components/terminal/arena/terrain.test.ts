import { describe, expect, it } from 'vitest'
import { ARENA } from './types'
import { HILL, heightAt, terrain } from './terrain'

describe('terrain', () => {
  it('is flat at the start, the pads and the rim, hilly elsewhere, and new on a new seed', () => {
    terrain.seed = 7
    expect(Math.abs(heightAt(0, 8))).toBe(0)
    for (const p of ARENA.pads) expect(Math.abs(heightAt(p.x, p.z))).toBeLessThan(1e-6)
    expect(Math.abs(heightAt(ARENA.radius, 0))).toBe(0)
    const grid = Array.from({ length: 400 }, (_, i) => heightAt(((i % 20) - 10) * 3.5, (Math.floor(i / 20) - 10) * 3.5))
    expect(Math.max(...grid)).toBeGreaterThan(1)
    expect(Math.max(...grid)).toBeLessThanOrEqual(HILL)
    terrain.seed = 8
    const other = Array.from({ length: 400 }, (_, i) => heightAt(((i % 20) - 10) * 3.5, (Math.floor(i / 20) - 10) * 3.5))
    expect(other).not.toEqual(grid)
  })
})

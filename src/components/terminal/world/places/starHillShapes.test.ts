import { describe, expect, it } from 'vitest'
import { SHAPES, outward } from './starHillShapes'

describe('shapes', () => {
  it('only join stars that exist, and every star has a line', () => {
    SHAPES.forEach((s) => {
      s.edges.forEach(([a, b]) => {
        expect(s.stars[a]).toBeDefined()
        expect(s.stars[b]).toBeDefined()
        expect(a).not.toBe(b)
      })
      s.stars.forEach((_, i) => expect(s.edges.some(([a, b]) => a === i || b === i)).toBe(true))
    })
  })

  it('has between six and ten stars in each, and a distinct name and key', () => {
    SHAPES.forEach((s) => {
      expect(s.stars.length).toBeGreaterThanOrEqual(6)
      expect(s.stars.length).toBeLessThanOrEqual(10)
    })
    expect(new Set(SHAPES.map((s) => s.key)).size).toBe(SHAPES.length)
    expect(new Set(SHAPES.map((s) => s.name)).size).toBe(SHAPES.length)
  })
})

describe('outward', () => {
  it('points away from the only line at an end star', () => {
    const shape = { stars: [[0, 0], [1, 0]] as [number, number][], edges: [[0, 1]] as [number, number][] }
    expect(outward(shape, 0)[0]).toBeCloseTo(-1)
    expect(outward(shape, 1)[0]).toBeCloseTo(1)
  })

  it('returns a unit vector, right by default', () => {
    const lone = { stars: [[0, 0]] as [number, number][], edges: [] as [number, number][] }
    expect(outward(lone, 0)).toEqual([1, 0])
    SHAPES.forEach((s) => s.stars.forEach((_, i) => expect(Math.hypot(...outward(s, i))).toBeCloseTo(1)))
  })
})

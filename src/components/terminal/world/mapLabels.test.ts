import { describe, expect, it } from 'vitest'
import { placeLabels, type Label } from './mapLabels'

const label = (x: number, y: number, width = 60): Label => ({ x, y, width, height: 12, gap: 8 })

describe('placeLabels', () => {
  it('writes a name above its dot when nothing is in the way', () => {
    expect(placeLabels([label(100, 100)], 560)).toEqual([{ x: 100, y: 92, align: 'center' }])
  })

  it('moves the second of two names that would cover each other', () => {
    const [first, second] = placeLabels([label(265, 258, 70), label(207, 262, 73)], 560)
    expect(first).toEqual({ x: 265, y: 250, align: 'center' })
    expect(second.y).toBeGreaterThan(262)
  })

  it('keeps a name near the edge on the paper', () => {
    const [placed] = placeLabels([label(10, 100, 60)], 560)
    expect(placed.x - 30).toBeGreaterThanOrEqual(0)
  })

  it('does not write a name over another dot', () => {
    const [, second] = placeLabels([label(100, 80), label(100, 100)], 560)
    expect(second).not.toEqual({ x: 100, y: 92, align: 'center' })
  })
})

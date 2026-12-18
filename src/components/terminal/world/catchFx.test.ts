import { describe, expect, it } from 'vitest'
import { RING_SECONDS, RING_WIDE, SPARK_LIFE, ringAt, sparkLevel } from './catchFx'

describe('the catch, seen', () => {
  const ring = { radius: 0, level: 0 }
  it('opens a ring quickly that fades as it widens, and is gone after a moment', () => {
    expect(ringAt(-1, 5, ring).level).toBe(0)
    const early = ringAt(0.15, 5, ring).radius
    expect(ringAt(0.15, 5, ring).level).toBeGreaterThan(0.5)
    expect(ringAt(RING_SECONDS * 0.6, 5, ring).radius).toBeGreaterThan(early)
    expect(ringAt(RING_SECONDS * 0.6, 5, ring).level).toBeLessThan(0.3)
    expect(ringAt(RING_SECONDS, 5, ring).level).toBe(0)
  })

  it('opens to the same size on the screen from near or far', () => {
    expect(ringAt(RING_SECONDS, 20, ring).radius / 20).toBeCloseTo(RING_WIDE)
    expect(ringAt(RING_SECONDS, 2, ring).radius / 2).toBeCloseTo(RING_WIDE)
  })

  it('leaves sparks that flare and fade out', () => {
    expect(sparkLevel(-0.1)).toBe(0)
    expect(sparkLevel(0.1)).toBeGreaterThan(sparkLevel(SPARK_LIFE * 0.7))
    expect(sparkLevel(SPARK_LIFE)).toBe(0)
  })
})

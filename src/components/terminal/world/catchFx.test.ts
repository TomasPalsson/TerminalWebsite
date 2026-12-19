import { describe, expect, it } from 'vitest'
import { BURST, HOME_SECONDS, HOME_WIDE, RING_SECONDS, RING_WIDE, SHED_MOST, SPARKS, SPARK_EVERY, SPARK_LIFE, headPixels, ringAt, sparkLevel, sparksDue } from './catchFx'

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

  it('keeps the head a bright bead however far it has flown, and bigger near', () => {
    expect(headPixels(150)).toBeGreaterThanOrEqual(14)
    expect(headPixels(3)).toBeGreaterThan(headPixels(80))
    expect(headPixels(0)).toBeLessThanOrEqual(48)
  })

  it('sheds sparks along the way even on a slow frame, and keeps room for the whole trail and the burst', () => {
    expect(sparksDue(-0.01)).toBe(0)
    expect(sparksDue(0)).toBe(1)
    expect(sparksDue(0.4)).toBe(SHED_MOST)
    expect(SPARKS).toBeGreaterThanOrEqual(Math.ceil(SPARK_LIFE / SPARK_EVERY) + BURST)
    expect(SPARK_LIFE).toBeGreaterThan(3)
  })

  it('opens a wider, slower ring where it reaches the sky', () => {
    expect(ringAt(HOME_SECONDS * 0.99, 100, ring, HOME_SECONDS, HOME_WIDE).radius).toBeGreaterThan(ringAt(RING_SECONDS * 0.99, 100, ring).radius)
    expect(ringAt(RING_SECONDS * 1.2, 100, ring, HOME_SECONDS, HOME_WIDE).level).toBeGreaterThan(0)
  })
})

import { describe, expect, it } from 'vitest'
import { Pacer, SPARED_FROM, poseEvery, spared, thinned } from './thrift'

describe('posing far-off animals less often', () => {
  it('poses an animal close by on every frame, on any device', () => {
    for (const quality of ['high', 'medium'] as const) expect(poseEvery(quality, 29)).toBe(0)
    for (const quality of ['low', 'minimal'] as const) expect(poseEvery(quality, SPARED_FROM - 1)).toBe(0)
  })

  it('lets more time pass the further off, but never so much that a walk stops reading as one', () => {
    let last = 0
    for (const distance of [10, 40, 80, 150, 400]) {
      const every = poseEvery('high', distance)
      expect(every).toBeGreaterThanOrEqual(last)
      expect(every).toBeLessThanOrEqual(1 / 12)
      last = every
    }
    expect(poseEvery('high', 400)).toBeGreaterThan(0)
  })

  it('poses at half the rate on a device that has to be spared, and starts sooner', () => {
    for (const quality of ['low', 'minimal'] as const) {
      for (const distance of [40, 80, 150]) expect(poseEvery(quality, distance)).toBeCloseTo(2 * poseEvery('high', distance))
      expect(poseEvery(quality, SPARED_FROM + 1)).toBeGreaterThan(0)
      expect(poseEvery(quality, 500)).toBeLessThanOrEqual(1 / 6)
    }
    expect([spared('high'), spared('medium'), spared('low'), spared('minimal')]).toEqual([false, false, true, true])
  })

  it('acts on every frame when nothing is to be spared', () => {
    const pacer = new Pacer()
    expect(pacer.take(0.016, 0)).toBeCloseTo(0.016)
    expect(pacer.take(0.02, 0)).toBeCloseTo(0.02)
  })

  it('lets frames pass and hands their time over with the next one, so no time is lost', () => {
    const pacer = new Pacer()
    let acted = 0
    let passed = 0
    for (let frame = 0; frame < 600; frame++) {
      const due = pacer.take(1 / 60, 1 / 20)
      if (due > 0) acted += 1
      passed += due
    }
    expect(acted).toBeGreaterThan(150)
    expect(acted).toBeLessThan(310)
    expect(passed).toBeGreaterThan(9.9)
    expect(passed).toBeLessThanOrEqual(10.0001)
  })

  it('takes every other frame at thirty poses a second on a sixty-frame screen, whatever the rounding', () => {
    const pacer = new Pacer()
    let acted = 0
    for (let frame = 0; frame < 600; frame++) if (pacer.take(1 / 60, 1 / 30) > 0) acted += 1
    expect(acted).toBe(300)
  })
})

describe('thinning a flock for a small device', () => {
  it('keeps every animal on a strong machine', () => {
    for (const count of [1, 5, 6, 8]) expect([thinned(count, 'high'), thinned(count, 'medium')]).toEqual([count, count])
  })

  it('keeps two in three on a phone and half on the weakest, and always at least one', () => {
    expect([8, 6, 5].map((count) => thinned(count, 'low'))).toEqual([6, 4, 4])
    expect([8, 6, 5].map((count) => thinned(count, 'minimal'))).toEqual([4, 3, 3])
    expect([thinned(1, 'low'), thinned(1, 'minimal')]).toEqual([1, 1])
  })
})

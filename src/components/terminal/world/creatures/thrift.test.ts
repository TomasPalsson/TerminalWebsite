import { describe, expect, it } from 'vitest'
import { Pacer, SPARED_FROM, poseEvery } from './thrift'

describe('posing far-off animals less often on small devices', () => {
  it('never spares a strong machine, nor an animal close by', () => {
    expect(poseEvery('high', 200)).toBe(0)
    expect(poseEvery('medium', 200)).toBe(0)
    expect(poseEvery('low', SPARED_FROM - 1)).toBe(0)
    expect(poseEvery('minimal', 2)).toBe(0)
  })

  it('spares a phone the far ones, at no fewer than twenty poses a second', () => {
    for (const quality of ['low', 'minimal'] as const) {
      expect(poseEvery(quality, SPARED_FROM + 1)).toBeGreaterThan(0)
      expect(poseEvery(quality, 500)).toBeLessThanOrEqual(1 / 20)
    }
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
})

import { describe, expect, it } from 'vitest'
import { BODIES, pickBody } from './starHillFacts'

describe('bodies', () => {
  it('each has a name and a fact that fits the chart card', () => {
    expect(new Set(BODIES.map((b) => b.name)).size).toBe(BODIES.length)
    BODIES.forEach((b) => {
      expect(b.fact.length).toBeGreaterThan(20)
      expect(b.fact.length).toBeLessThanOrEqual(120)
    })
  })

  it('picks by roll across the whole list and never repeats the last one', () => {
    expect(pickBody(0).name).toBe(BODIES[0].name)
    expect(pickBody(0.9999).name).toBe(BODIES[BODIES.length - 1].name)
    expect(pickBody(0, BODIES[0].name).name).not.toBe(BODIES[0].name)
  })
})

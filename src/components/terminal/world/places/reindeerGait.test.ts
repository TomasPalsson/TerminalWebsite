import { describe, expect, it } from 'vitest'
import { GRAZE, HIND_LEG, LEG, dropOf, dutyOf, legAt, neckFor, reachOf, scrapeAt, strideOf, trotOf } from './reindeerGait'
import { TROT, WALK } from './reindeerHerd'

describe('a reindeer\'s gaits', () => {
  it('walks at a walk and trots at a trot', () => {
    expect(trotOf(WALK)).toBe(0)
    expect(trotOf(TROT)).toBe(1)
    // A calf has to trot where a bull still walks
    expect(trotOf(2, 0.62)).toBeGreaterThan(trotOf(2, 1))
  })

  it('steps longer and quicker the faster it goes', () => {
    expect(strideOf(TROT)).toBeGreaterThan(strideOf(WALK))
    expect(TROT / strideOf(TROT)).toBeGreaterThan(WALK / strideOf(WALK))
  })

  it.each([0.6, WALK, 2.2, 3.4, TROT])('holds a hoof still on the ground at %f m/s', (speed) => {
    // While down, a hoof moves back under the body by the leg's whole swing: that has to be the ground covered
    const covered = strideOf(speed) * dutyOf(speed)
    expect(2 * LEG * Math.sin(reachOf(speed))).toBeCloseTo(covered, 5)
    // The hind legs are shorter and swing further to cover the same ground
    expect(2 * HIND_LEG * Math.sin(reachOf(speed, 1, HIND_LEG))).toBeCloseTo(covered, 5)
  })

  it('carries the body as high as the planted leg of a pair lets it, and where it was while both are in the air', () => {
    const [duty, reach] = [0.6, 0.5]
    // One leg straight down under the body, the other in the air: nothing to give
    expect(dropOf(duty / 2, duty + 0.2, duty, reach, 9)).toBeCloseTo(0, 9)
    // One just set down at full reach: as much lower as a leg at that slant stands
    expect(dropOf(0, duty + 0.2, duty, reach, 9)).toBeCloseTo(1 - Math.cos(reach), 9)
    // Both down, one coming and one going: the mean of the two
    expect(dropOf(0, duty / 2, duty, reach, 9)).toBeCloseTo((1 - Math.cos(reach)) / 2, 9)
    expect(dropOf(0.7, 0.8, 0.4, reach, 0.123)).toBe(0.123)
  })

  it('reaches no further than a leg can', () => {
    expect(reachOf(9)).toBeLessThanOrEqual(0.78)
    expect(reachOf(0)).toBe(0)
  })

  it('has each hoof down for its share of the round and up for the rest', () => {
    const duty = dutyOf(WALK)
    expect(legAt(0, duty)).toEqual({ swing: 1, lift: 0 })
    expect(legAt(duty / 2, duty).swing).toBeCloseTo(0, 5)
    expect(legAt(duty - 1e-6, duty).swing).toBeCloseTo(-1, 3)
    const mid = legAt(duty + (1 - duty) / 2, duty)
    expect(mid.lift).toBeCloseTo(1, 5)
    expect(mid.swing).toBeCloseTo(0, 5)
    expect(legAt(3.25, duty)).toEqual(legAt(0.25, duty))
  })

  it('has air in the trot: no hoof is down half the time', () => {
    expect(dutyOf(TROT)).toBeLessThan(0.5)
    expect(dutyOf(WALK)).toBeGreaterThan(0.5)
  })

  it('scrapes with the hoof out in front, knee up on the way out and straight on the way back', () => {
    for (let t = 0; t < 2; t += 0.05) {
      const { swing, fold } = scrapeAt(t)
      expect(swing).toBeLessThan(0)
      expect(fold).toBeGreaterThan(0)
    }
  })

  it('bends the neck right down to graze and lifts it to look', () => {
    expect(neckFor(0)).toEqual({ bend: GRAZE.bend, open: GRAZE.open, stretch: 1 + GRAZE.stretch })
    expect(neckFor(0.6)).toEqual({ bend: 0, open: 0, stretch: 1 })
    expect(neckFor(1).bend).toBeLessThan(0)
    expect(neckFor(1).stretch).toBe(1)
  })
})

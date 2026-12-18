import { describe, expect, it } from 'vitest'
import { CRACK_FROM, MARKS, clearMarks, markCrack, newMarks } from './iceCrack'

describe('cracks in the ice over the frozen-in light', () => {
  it('starts each crack between the light and the blow, no further than a step from the light', () => {
    const marks = newMarks()
    markCrack(marks, { x: 10, z: 10 }, { x: 10, z: 30 }, 5)
    expect(marks.count).toBe(1)
    expect(Math.hypot(marks.x[0], marks.z[0])).toBeCloseTo(CRACK_FROM)
    expect(marks.z[0]).toBeGreaterThan(0)
    expect(marks.at[0]).toBe(5)
    markCrack(marks, { x: 10, z: 10 }, { x: 10.4, z: 10 }, 6)
    expect(Math.hypot(marks.x[1], marks.z[1])).toBeLessThanOrEqual(0.4)
  })

  it('spreads the cracks round the light and keeps no more than it can draw', () => {
    const marks = newMarks()
    for (let i = 0; i < MARKS + 2; i++) markCrack(marks, { x: 0, z: 0 }, { x: 5, z: 0 }, i)
    expect(marks.count).toBe(MARKS)
    const angles = marks.x.map((x, i) => Math.atan2(marks.z[i], x))
    expect(new Set(angles.map((a) => a.toFixed(2))).size).toBe(MARKS)
    clearMarks(marks)
    expect(marks.count).toBe(0)
  })
})

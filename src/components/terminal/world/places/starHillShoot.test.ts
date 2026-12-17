import { describe, expect, it } from 'vitest'
import { SECONDS, newShoot, stepShoot, writeStreak } from './starHillShoot'

const rolls = (...values: number[]) => {
  let i = 0
  return () => values[i++ % values.length]
}

describe('shooting star', () => {
  it('waits for the constellations to show and for its time', () => {
    const s = newShoot(5)
    stepShoot(s, 10, false, rolls(0.5))
    expect(s.live).toBe(false)
    stepShoot(s, 3, true, rolls(0.5))
    expect(s.live).toBe(false)
    stepShoot(s, 10, true, rolls(0.5))
    expect(s.live).toBe(true)
  })

  it('ends after crossing and rests before the next', () => {
    const s = newShoot(0)
    stepShoot(s, 1, true, rolls(0.5))
    stepShoot(s, 1 + SECONDS + 0.5, true, rolls(0.5))
    expect(s.live).toBe(false)
    expect(s.next).toBeGreaterThan(1 + SECONDS + 5)
  })

  it('writes a head on the sphere with the trail behind it, and nothing when idle', () => {
    const s = newShoot(0)
    const [pos, size] = [new Float32Array(30), new Float32Array(10)]
    writeStreak(s, 1, pos, size, 0, 10, 60)
    expect(Array.from(size).every((v) => v === 0)).toBe(true)
    stepShoot(s, 1, true, rolls(0.3, 0.4, 0.9))
    writeStreak(s, 1 + SECONDS * 0.6, pos, size, 0, 10, 60)
    expect(size[0]).toBeGreaterThan(size[5])
    expect(size[0]).toBeGreaterThan(5)
    expect(Math.hypot(pos[0], pos[1], pos[2])).toBeCloseTo(60, 3)
  })
})

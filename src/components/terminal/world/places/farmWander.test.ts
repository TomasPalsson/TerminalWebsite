import { describe, expect, it } from 'vitest'
import { BODY, Flock } from './farmWander'

const PEN = { x0: -11, x1: 1, z0: -4.5, z1: 4.5 }
const DT = 1 / 30

function minGap(f: Flock): number {
  let gap = Infinity
  f.sheep.forEach((a, i) => f.sheep.slice(i + 1).forEach((b) => (gap = Math.min(gap, Math.hypot(a.x - b.x, a.z - b.z)))))
  return gap
}

const within = (f: Flock) => f.sheep.every((s) => s.x >= PEN.x0 && s.x <= PEN.x1 && s.z >= PEN.z0 && s.z <= PEN.z1)

const TROUGH = { x0: -3.5, x1: -1.3, z0: 3.3, z1: 4.0 }

describe('Flock', () => {
  it('starts with eight sheep that do not overlap, all inside', () => {
    const f = new Flock(PEN, 8, 3)
    expect(f.sheep).toHaveLength(8)
    expect(within(f)).toBe(true)
    expect(minGap(f)).toBeGreaterThanOrEqual(BODY * 2 - 1e-6)
  })

  it('never leaves the fold and never walks through another sheep, minutes on', () => {
    for (const seed of [1, 7, 42]) {
      const f = new Flock(PEN, 8, seed)
      let worst = Infinity
      for (let i = 0; i < 30 * 240; i++) {
        f.update(DT, i % 900 < 300 ? { x: -5, z: 0 } : null)
        if (i === 30 * 60) f.scatterHay()
        worst = Math.min(worst, minGap(f))
        expect(within(f)).toBe(true)
      }
      expect(worst).toBeGreaterThanOrEqual(BODY * 2 - 1e-6)
    }
  })

  it('moves its legs only while it walks, and does walk now and then', () => {
    const f = new Flock(PEN, 8, 5)
    let walked = 0
    for (let i = 0; i < 30 * 90; i++) {
      const before = f.sheep.map((s) => s.gait)
      f.update(DT, null)
      f.sheep.forEach((s, k) => {
        if (s.gait !== before[k]) {
          walked++
          expect(s.mode).toBe('walk')
        }
      })
    }
    expect(walked).toBeGreaterThan(100)
  })

  it('turns its head towards a visitor who comes close', () => {
    const f = new Flock(PEN, 1, 9)
    const s = f.sheep[0]
    s.mode = 'stand'
    s.timer = 100
    const goal = { x: s.x + Math.sin(s.yaw + 0.7) * 3, z: s.z + Math.cos(s.yaw + 0.7) * 3 }
    for (let i = 0; i < 90; i++) f.update(DT, goal)
    expect(s.look).toBeGreaterThan(0.5)
  })

  it('comes to eat when hay is scattered, and goes back to wandering when it is gone', () => {
    const f = new Flock(PEN, 8, 11)
    f.scatterHay()
    for (let i = 0; i < 30 * 15; i++) f.update(DT, null)
    const eating = f.sheep.filter((s) => s.mode === 'eat').length
    expect(eating).toBeGreaterThanOrEqual(5)
    for (let i = 0; i < 30 * 120; i++) f.update(DT, null)
    expect(f.piles).toHaveLength(0)
    expect(f.sheep.every((s) => s.mode !== 'eat')).toBe(true)
  })

  it('shakes when petted', () => {
    const f = new Flock(PEN, 3, 2)
    f.pet(1)
    expect(f.sheep[1].shake).toBe(1)
    f.update(0.5, null)
    expect(f.sheep[1].shake).toBeLessThan(1)
  })
  it('goes round a trough and never stands in it', () => {
    const f = new Flock(PEN, 8, 21, [TROUGH])
    for (let i = 0; i < 30 * 200; i++) {
      f.update(DT, null)
      if (i === 30 * 40) f.scatterHay()
      for (const s of f.sheep) {
        const inside = s.x > TROUGH.x0 - BODY + 1e-6 && s.x < TROUGH.x1 + BODY - 1e-6 && s.z > TROUGH.z0 - BODY + 1e-6 && s.z < TROUGH.z1 + BODY - 1e-6
        expect(inside).toBe(false)
      }
      expect(within(f)).toBe(true)
    }
  })
})

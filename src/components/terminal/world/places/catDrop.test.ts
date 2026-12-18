import { describe, expect, it } from 'vitest'
import { DROP, dropAt, dropTime, type Drop } from './catDrop'

const [HIGH, EDGE, FAR, LANDS] = [1.05, 0.3, 1.25, 0.85]
const blank = (): Drop => ({ along: 0, lift: 0, pitch: 0, air: 0, crouch: 0, done: false })
/** The whole way down, sixty times a second */
const way = () => {
  const all: (Drop & { t: number })[] = []
  for (let t = 0; t <= dropTime(HIGH) + 1e-9; t += 1 / 60) all.push({ t, ...dropAt(t, HIGH, EDGE, FAR, LANDS, blank()) })
  all.push({ t: dropTime(HIGH), ...dropAt(dropTime(HIGH) + 1e-6, HIGH, EDGE, FAR, LANDS, blank()) })
  return all
}

describe('the cat coming down off the bale', () => {
  it('reaches down the face with its hind paws still on top, and is steepest as it pushes off', () => {
    const reach = way().filter((at) => at.t < DROP.reach)
    for (const at of reach) {
      expect(at.lift).toBe(HIGH)
      expect(at.along).toBeLessThan(EDGE + DROP.out + 1e-9)
    }
    expect(reach.at(-1)?.pitch).toBeLessThan(-0.75)
    expect(reach.at(-1)?.crouch).toBeGreaterThan(0.95)
    expect(Math.min(...way().map((at) => at.pitch))).toBeGreaterThan(-DROP.tip - 1e-9)
  })

  it('never rises above the perch, and falls as things fall', () => {
    const all = way()
    let was = 0
    for (let i = 1; i < all.length; i++) {
      expect(all[i].lift).toBeLessThanOrEqual(all[i - 1].lift + 1e-9)
      const fell = all[i - 1].lift - all[i].lift
      // Quicker and quicker until the fore paws touch
      if (all[i].air === 1 && all[i - 1].air === 1 && all[i].lift > 0.2) expect(fell).toBeGreaterThan(was - 1e-9)
      was = fell
    }
  })

  it('lands fore paws first with its body nearly level, then hind, and ends gathered where it was going', () => {
    const all = way()
    const touch = DROP.body * Math.sin(DROP.fore)
    const first = all.find((at) => at.lift <= touch + 1e-6)
    expect(first).toBeDefined()
    // Fore paws on the ground while the hind paws are still a hand above it: nose down, but far from a dive
    expect(first?.pitch).toBeLessThan(-0.25)
    expect(first?.pitch).toBeGreaterThan(-0.45)
    const last = all.at(-1) as Drop
    expect(last.done).toBe(true)
    expect(last.lift).toBeCloseTo(0, 6)
    expect(last.pitch).toBeCloseTo(0, 6)
    expect(last.along).toBeCloseTo(FAR, 6)
    expect(last.air).toBe(0)
    expect(last.crouch).toBeCloseTo(LANDS, 6)
  })

  it('goes without a jump from one frame to the next', () => {
    const all = way()
    for (let i = 1; i < all.length; i++) {
      expect(Math.abs(all[i].pitch - all[i - 1].pitch)).toBeLessThan(0.1)
      expect(Math.abs(all[i].along - all[i - 1].along)).toBeLessThan(0.05)
      expect(Math.abs(all[i].lift - all[i - 1].lift)).toBeLessThan(0.09)
      expect(Math.abs(all[i].air - all[i - 1].air)).toBeLessThan(0.2)
      expect(Math.abs(all[i].crouch - all[i - 1].crouch)).toBeLessThan(0.2)
    }
  })
})

import { describe, expect, it } from 'vitest'
import { addKill, bumpCombo, hitstop, slow, STREAK_WINDOW, tickFeel } from './feel'

const fresh = () => ({ st: { n: 0, left: 0 }, s: { left: 0, scale: 1, ease: 0, sinceStop: 99, rate: 1 } })

describe('feel', () => {
  it('counts a streak, shouts at milestones and breaks after the window', () => {
    const { st, s } = fresh()
    const shouts = Array.from({ length: 50 }, () => addKill(st)).filter(Boolean)
    expect(shouts).toEqual([25, 50])
    tickFeel(STREAK_WINDOW - 0.1, st, s)
    expect(st.n).toBe(50)
    tickFeel(0.2, st, s)
    expect(st.n).toBe(0)
  })

  it('slows time, keeps the stronger slow-down, and eases back to 1', () => {
    const { st, s } = fresh()
    slow(1, 0.25, s)
    slow(0.5, 0.5, s)
    expect(tickFeel(0.1, st, s)).toBe(0.25)
    tickFeel(0.8, st, s)
    const easing = tickFeel(0.05, st, s)
    expect(easing).toBeGreaterThan(0.25)
    expect(easing).toBeLessThan(1)
    tickFeel(0.1, st, s)
    expect(tickFeel(0.016, st, s)).toBe(1)
  })

  it('drops a hitstop that comes too soon after the last', () => {
    const { st, s } = fresh()
    hitstop(0.05, s)
    expect(tickFeel(0.01, st, s)).toBeLessThan(0.1)
    tickFeel(0.1, st, s)
    hitstop(0.05, s)
    expect(tickFeel(0.01, st, s)).toBe(1)
  })
})

describe('bumpCombo', () => {
  it('counts kills within the gap and restarts after it', () => {
    expect(bumpCombo(100)).toBe(1)
    expect(bumpCombo(100.2)).toBe(2)
    expect(bumpCombo(100.4)).toBe(3)
    expect(bumpCombo(101)).toBe(1)
  })
})

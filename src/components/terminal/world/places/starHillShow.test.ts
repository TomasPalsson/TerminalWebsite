import { describe, expect, it } from 'vitest'
import { HOLD_SECONDS, drawn, newShow, tick, toggle } from './starHillShow'

describe('show', () => {
  it('starts hidden and toggles with each touch', () => {
    const s = newShow()
    expect(tick(s, 0)).toBe(false)
    expect(toggle(s, 5)).toBe(true)
    expect(toggle(s, 8)).toBe(false)
  })

  it('lets go by itself after the hold, not before', () => {
    const s = newShow()
    toggle(s, 10)
    expect(tick(s, 10 + HOLD_SECONDS - 1)).toBe(true)
    expect(tick(s, 10 + HOLD_SECONDS + 1)).toBe(false)
  })

  it('counts the seconds since the touch, from zero', () => {
    const s = newShow()
    toggle(s, 100)
    expect(drawn(s, 103.5)).toBeCloseTo(3.5)
    toggle(s, 110)
    expect(drawn(s, 111)).toBe(0)
  })

  it('a second touch after expiry shows again', () => {
    const s = newShow()
    toggle(s, 0)
    tick(s, 200)
    expect(toggle(s, 201)).toBe(true)
  })
})

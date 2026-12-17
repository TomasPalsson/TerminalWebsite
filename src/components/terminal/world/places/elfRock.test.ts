import { describe, expect, it } from 'vitest'
import {
  GIFTS, KNOCKS, KNOCK_LENGTH, NOTES, ORDER, WINDOWS, bellSwing, gazeAt, leaveGift, noGift, relightAt, stepGift, windowLevel,
} from './elfRockBehaviour'
import { rockField, hitRock } from './elfRockField'
import { plan } from './elfRockLayout'
import { buildElfRock } from './elfRockBuild'

describe('the knock', () => {
  it('comes in three knocks, in order', () => {
    expect(KNOCKS).toHaveLength(3)
    expect([...KNOCKS].sort((a, b) => a - b)).toEqual(KNOCKS)
  })

  it('leaves every window lit before the knock and after it', () => {
    for (let w = 0; w < WINDOWS; w++) {
      expect(windowLevel(-1, w)).toBe(1)
      expect(windowLevel(KNOCK_LENGTH + 0.1, w)).toBe(1)
    }
  })

  it('puts the windows out one after another, and all of them are dark at once for a while', () => {
    ORDER.slice(0, -1).forEach((w, i) => {
      const t = 1.9 + i * 0.3 + 0.25
      expect(windowLevel(t, w)).toBe(0)
      expect(windowLevel(t, ORDER[i + 1])).toBe(1)
    })
    const allDark = 1.9 + (WINDOWS - 1) * 0.3 + 0.8
    for (let w = 0; w < WINDOWS; w++) expect(windowLevel(allDark, w)).toBe(0)
  })

  it('lights them up again in the same order, one by one', () => {
    const times = ORDER.map(relightAt)
    expect([...times].sort((a, b) => a - b)).toEqual(times)
    expect(new Set(times).size).toBe(WINDOWS)
  })
})

describe('the gift', () => {
  it('stays as it is while you keep looking at it', () => {
    const left = leaveGift()
    expect(stepGift(left, 'at')).toEqual({ state: left, changed: false })
    expect(stepGift(left, 'between').changed).toBe(false)
  })

  it('becomes the next thing only after you looked away and back', () => {
    let state = leaveGift()
    state = stepGift(state, 'away').state
    expect(state.phase).toBe('away')
    const back = stepGift(state, 'at')
    expect(back.changed).toBe(true)
    expect(back.state.item).toBe(1)
    expect(back.state.phase).toBe('seen')
  })

  it('goes round through every gift and comes back to the coin', () => {
    let state = leaveGift()
    for (let i = 0; i < GIFTS.length; i++) state = stepGift(stepGift(state, 'away').state, 'at').state
    expect(state.item).toBe(0)
  })

  it('does nothing when there is no gift', () => {
    expect(stepGift(noGift, 'away').state).toEqual(noGift)
    expect(stepGift(noGift, 'at').changed).toBe(false)
  })

  it('tells looking from looking away', () => {
    expect(gazeAt(0.99, 2)).toBe('at')
    expect(gazeAt(-0.5, 2)).toBe('away')
    expect(gazeAt(0.99, 12)).toBe('away')
    expect(gazeAt(0.6, 3)).toBe('between')
  })
})

describe('bell and notes', () => {
  it('swings and then settles', () => {
    expect(bellSwing(0)).toBeGreaterThan(bellSwing(1))
    expect(bellSwing(10)).toBe(0)
    expect(bellSwing(-1)).toBe(0)
  })

  it('gives every mushroom a different note', () => {
    expect(new Set(NOTES).size).toBe(NOTES.length)
  })
})

describe('the rock', () => {
  const { field, doors, windows } = plan()

  it('is solid in the middle and open outside', () => {
    expect(field(0, 1.2, -0.3)).toBeLessThan(0)
    expect(field(0, 1, 4)).toBeGreaterThan(0)
    expect(field(0, 6, 0)).toBeGreaterThan(0)
  })

  it('is about three and a half metres high', () => {
    const top = hitRock(rockField([]), [-0.5, 6, -0.5], [0, -1, 0]).at[1]
    expect(top).toBeGreaterThan(3)
    expect(top).toBeLessThan(3.8)
  })

  it('has every door and window on the surface, facing out', () => {
    for (const d of [...doors, ...windows]) {
      expect(Number.isFinite(d.at[0] + d.at[1] + d.at[2] + d.yaw)).toBe(true)
      expect(Math.cos(d.yaw)).toBeGreaterThan(0)
    }
  })

  it('stays inside the budget', () => {
    const built = buildElfRock()
    const tris = (g: { index: { count: number } | null; attributes: { position: { count: number } } }) => (g.index ? g.index.count : g.attributes.position.count) / 3
    const total = tris(built.rock) + tris(built.village) + tris(built.glow) + 2 * tris(built.ferns) + tris(built.sprites)
    expect(total).toBeLessThan(52000)
  })
})

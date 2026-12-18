import { describe, expect, it } from 'vitest'
import { WIND } from './heath'
import { SKY_TIER, STEPPING_OUT, SUBSTORM, WEATHER, dice, showerAt, spell, substorm, weatherAt } from './skyLife'

const { every, onset, wane, patches } = SUBSTORM
const each = (from: number, to: number, step: number) => Array.from({ length: Math.ceil((to - from) / step) }, (_, i) => from + i * step)

describe('the aurora\'s substorm', () => {
  it('is the same night whenever it is asked', () => {
    expect(substorm(321.5)).toEqual(substorm(321.5))
    expect(substorm(100, substorm(7))).toEqual(substorm(100))
  })

  it('begins as a quiet arc low in the north that brightens and creeps south', () => {
    const [early, late] = [substorm(5), substorm(onset - 2)]
    expect(early.breakup).toBe(0)
    expect(early.patches).toBeLessThan(0.01)
    expect(early.oval).toBeGreaterThan(3)
    expect(early.activity).toBeLessThan(0.12)
    expect(late.arc).toBeGreaterThan(early.arc + 0.4)
    expect(late.oval).toBeLessThan(early.oval - 0.4)
    expect(late.oval).toBeGreaterThan(2.5)
  })

  it('breaks up within seconds, races overhead and fills the sky', () => {
    const peak = substorm(onset + 24)
    expect(substorm(onset + 10).breakup).toBeGreaterThan(0.7)
    expect(peak.oval).toBeLessThan(0.2)
    expect(peak.activity).toBeGreaterThan(0.65)
    expect(peak.arc).toBeLessThan(0.2)
  })

  it('reaches overhead in every substorm, a weak one too', () => {
    for (let n = 0; n < 40; n++) expect(substorm(n * every + onset + 30).oval).toBeLessThan(0.2)
  })

  it('fades to pulsating patches, and those to the arc again', () => {
    const after = substorm(patches + 4)
    expect(after.breakup).toBeLessThan(0.1)
    expect(after.patches).toBeGreaterThan(0.55)
    expect(after.activity).toBeGreaterThan(0.15)
    expect(after.activity).toBeLessThan(0.45)
    const end = substorm(every - 0.01)
    expect(end.patches).toBeLessThan(0.01)
    expect(end.oval).toBeCloseTo(3.3, 1)
  })

  it('never jumps: not within a substorm and not from one to the next', () => {
    const step = 0.1
    for (const t of each(0, every * 3, step)) {
      const [a, b] = [substorm(t), substorm(t + step)]
      expect(Math.abs(b.arc - a.arc)).toBeLessThan(0.02)
      expect(Math.abs(b.breakup - a.breakup)).toBeLessThan(0.03)
      expect(Math.abs(b.oval - a.oval)).toBeLessThan(0.06)
      expect(Math.abs(b.activity - a.activity)).toBeLessThan(0.03)
      expect(b.flow).toBeGreaterThan(a.flow)
      expect(b.flow - a.flow).toBeLessThan(step * 4)
    }
  })

  it('moves its folds faster through a breakup than before it', () => {
    const quiet = substorm(40).flow - substorm(39).flow
    const wild = substorm((onset + wane) / 2 + 1).flow - substorm((onset + wane) / 2).flow
    expect(quiet).toBeCloseTo(1, 5)
    expect(wild).toBeGreaterThan(1.8)
  })

  it('sends its surge from east to west', () => {
    expect(substorm(onset).surge).toBeGreaterThan(substorm(onset + 20).surge)
    expect(substorm(onset + 60).surge).toBeLessThan(-8)
  })

  it('has its first breakup under a minute after somebody steps out', () => {
    expect(substorm(STEPPING_OUT).arc).toBeGreaterThan(0.6)
    expect(onset - STEPPING_OUT).toBeGreaterThan(20)
    expect(onset - STEPPING_OUT).toBeLessThan(60)
    expect(substorm(STEPPING_OUT + 55).breakup).toBeGreaterThan(0.6)
  })
})

describe('the weather', () => {
  it('starts calm and clear with ice in the air, and no shower anywhere near', () => {
    const w = weatherAt(STEPPING_OUT)
    expect(w.dust).toBe(1)
    expect(w.veil).toBe(0)
    expect(w.wind).toBeCloseTo(0.5, 5)
    expect(showerAt(w, 0, 0)).toBe(0)
  })

  it('draws a veil over, then blows, then snows: one after the other', () => {
    expect(weatherAt(175).veil).toBeGreaterThan(0.55)
    expect(weatherAt(175).dust).toBe(0)
    const windy = each(205, 260, 0.5).map((t) => weatherAt(t).wind)
    expect(Math.max(...windy)).toBeGreaterThan(1.8)
    expect(Math.min(...windy)).toBeGreaterThan(0.5)
    expect(weatherAt(240).shower).toBeGreaterThan(0.65)
    expect(weatherAt(240).veil).toBe(0)
  })

  it('leaves the first two breakups of a visit a clear sky', () => {
    for (const t of [...each(onset, wane, 2), ...each(every + onset, every + wane + 20, 2)]) {
      const w = weatherAt(t)
      expect(w.veil).toBeLessThan(0.01)
      expect(showerAt(w, 0, 0)).toBe(0)
    }
  })

  it('brings the shower down the wind: upwind it snows first, and it passes', () => {
    const { from, start, speed, half } = WEATHER.shower
    const overhead = from - start / speed
    const [up, down] = [[-150 * WIND[0], -150 * WIND[1]], [150 * WIND[0], 150 * WIND[1]]]
    const early = weatherAt(overhead - 15)
    expect(showerAt(early, up[0], up[1])).toBeGreaterThan(0.6)
    expect(showerAt(early, down[0], down[1])).toBe(0)
    expect(showerAt(weatherAt(overhead), 0, 0)).toBeGreaterThan(0.65)
    const late = weatherAt(overhead + 15)
    expect(showerAt(late, up[0], up[1])).toBe(0)
    expect(showerAt(late, down[0], down[1])).toBeGreaterThan(0.6)
    expect(showerAt(weatherAt(overhead + (half + 5) / speed), 0, 0)).toBe(0)
  })

  it('never jumps, round the turn of its cycle either', () => {
    for (const t of each(0, WEATHER.every * 2, 0.1)) {
      const [a, b] = [weatherAt(t), weatherAt(t + 0.1)]
      expect(Math.abs(b.veil - a.veil)).toBeLessThan(0.02)
      expect(Math.abs(b.dust - a.dust)).toBeLessThan(0.02)
      expect(Math.abs(b.shower - a.shower)).toBeLessThan(0.04)
      expect(Math.abs(b.wind - a.wind)).toBeLessThan(0.12)
      expect(Math.abs(showerAt(b, 0, 0) - showerAt(a, 0, 0))).toBeLessThan(0.05)
    }
  })
})

describe('what a quality affords of the sky', () => {
  it('gives the smallest nothing that crosses the sky, no sheets and no dust', () => {
    expect(SKY_TIER.minimal).toMatchObject({ meteors: 0, sheets: 0, dust: 0 })
  })

  it('never gives a cheaper tier more than a dearer one', () => {
    const order = [SKY_TIER.high, SKY_TIER.medium, SKY_TIER.low, SKY_TIER.minimal]
    for (let i = 1; i < order.length; i++) for (const key of ['meteors', 'sheets', 'dust', 'flurry'] as const) expect(order[i][key]).toBeLessThanOrEqual(order[i - 1][key])
  })

  it('lets a shower bring more snow on every tier', () => {
    for (const tier of Object.values(SKY_TIER)) expect(tier.flurry).toBeGreaterThan(1.5)
  })
})

describe('the small sums', () => {
  it('spell rises, stays and falls', () => {
    expect([0, 1.5, 3, 5.5, 7].map((x) => spell(1, 2, 5, 6, x))).toEqual([0, 0.5, 1, 0.5, 0])
  })

  it('dice stays between 0 and 1 and differs from turn to turn', () => {
    const rolls = each(0, 50, 1).map((n) => dice(n, 1))
    expect(Math.min(...rolls)).toBeGreaterThanOrEqual(0)
    expect(Math.max(...rolls)).toBeLessThan(1)
    expect(new Set(rolls.map((r) => r.toFixed(3))).size).toBeGreaterThan(40)
  })
})

import { describe, expect, it } from 'vitest'
import { FIREBALL, FLOOR, RADIANT, SATELLITE, along, blankStreak, fireball, meteor, meteorEvery, satellite, skyEvents, streaksFor, type Dir } from './skyStreaks'

const each = (from: number, to: number, step: number) => Array.from({ length: Math.ceil((to - from) / step) }, (_, i) => from + i * step)
const length = (d: Dir) => Math.hypot(d[0], d[1], d[2])
const angle = (a: Dir, b: Dir) => Math.acos(Math.min(1, a[0] * b[0] + a[1] * b[1] + a[2] * b[2]))
const height = (d: Dir) => Math.asin(d[1])

describe('going round the sky', () => {
  it('goes from one direction to the other by the shortest way, staying on the sky', () => {
    const [a, b]: Dir[] = [[1, 0, 0], [0, 1, 0]]
    const mid = along(a, b, 0.5, [0, 0, 0])
    expect(length(mid)).toBeCloseTo(1, 6)
    expect(angle(a, mid)).toBeCloseTo(Math.PI / 4, 6)
    expect(along(a, b, 0, [0, 0, 0])).toEqual([1, 0, 0])
    expect(along(a, a, 0.7, [0, 0, 0])).toEqual([1, 0, 0])
  })
})

describe('shooting stars', () => {
  it('come one now and then on a quiet night: from two slots only, a second or less each', () => {
    const s = blankStreak()
    const seen = each(0, 600, 0.05).filter((t) => meteor(t, 0, false, s) || meteor(t, 1, false, s)).length * 0.05
    expect(seen).toBeGreaterThan(10)
    expect(seen).toBeLessThan(60)
    expect(each(0, 300, 0.05).some((t) => meteor(t, 2, false, s))).toBe(false)
  })

  it('rain in a storm', () => {
    const s = blankStreak()
    const at = (t: number) => each(0, 6, 1).filter((slot) => meteor(t, slot, true, s)).length
    const counts = each(0, 60, 0.1).map(at)
    expect(counts.reduce((a, b) => a + b, 0) / counts.length).toBeGreaterThan(1)
    expect(meteorEvery(0, true)).toBeLessThan(meteorEvery(0, false) / 5)
  })

  it('fly away from the radiant (and a little down), head first, and stay above the far mountains', () => {
    const s = blankStreak()
    let flown = 0
    for (const t of each(0, 900, 0.07)) {
      for (const slot of [0, 1]) {
        if (!meteor(t, slot, false, s)) continue
        flown += 1
        expect(length(s.head)).toBeCloseTo(1, 5)
        expect(height(s.head)).toBeGreaterThan(FLOOR - 1e-6)
        expect(height(s.tail)).toBeGreaterThan(FLOOR - 1e-6)
        expect(s.glow).toBeGreaterThanOrEqual(0)
        expect(s.glow).toBeLessThanOrEqual(1)
        if (angle(s.head, s.tail) > 0.02 && height(s.head) > FLOOR + 0.05) expect(angle(s.head, RADIANT)).toBeGreaterThan(angle(s.tail, RADIANT) - 0.04)
      }
    }
    expect(flown).toBeGreaterThan(100)
  })

  it('are the same ones whenever asked', () => {
    const [a, b] = [blankStreak(), blankStreak()]
    const t = each(0, 200, 0.05).find((x) => meteor(x, 0, false, a))!
    meteor(t + 50, 0, false, b)
    expect(meteor(t, 0, false, b)).toBe(true)
    expect(b).toEqual(a)
  })
})

describe('the fireball', () => {
  const first = each(0, FIREBALL.every, 0.05).find((t) => fireball(t, blankStreak(), blankStreak()) > 0)!

  it('comes once in every turn, and rarely', () => {
    expect(FIREBALL.every).toBeGreaterThan(100)
    for (let n = 0; n < 6; n++) expect(each(n * FIREBALL.every, (n + 1) * FIREBALL.every, 0.5).some((t) => fireball(t, blankStreak(), blankStreak()) === 2)).toBe(true)
  })

  it('flies, then leaves a train that hangs for seconds, widens and fades', () => {
    const [wake, ball] = [blankStreak(), blankStreak()]
    expect(fireball(first + FIREBALL.flight * 0.5, wake, ball)).toBe(2)
    expect(ball.kind).toBe(1)
    expect(wake.kind).toBe(2)
    expect(ball.width).toBeGreaterThan(0.008)
    const [soon, later] = [blankStreak(), blankStreak()]
    expect(fireball(first + FIREBALL.flight + 1, soon, ball)).toBe(1)
    expect(fireball(first + FIREBALL.flight + 5, later, ball)).toBe(1)
    expect(angle(soon.head, soon.tail)).toBeGreaterThan(0.25)
    expect(later.glow).toBeLessThan(soon.glow)
    expect(later.width).toBeGreaterThan(soon.width)
    expect(fireball(first + FIREBALL.flight + FIREBALL.train + 0.1, wake, ball)).toBe(0)
  })
})

describe('the satellite', () => {
  it('takes about a minute, moves steadily and climbs high', () => {
    const s = blankStreak()
    const seen = each(0, SATELLITE.every, 0.5).filter((t) => satellite(t, s))
    expect(seen.length * 0.5).toBeCloseTo(SATELLITE.pass, -1)
    const heads = seen.map((t) => (satellite(t, s), [...s.head] as Dir))
    const steps = heads.slice(1).map((h, i) => angle(h, heads[i]))
    expect(Math.max(...steps)).toBeLessThan(0.03)
    expect(Math.max(...heads.map(height))).toBeGreaterThan(0.9)
  })

  it('is not drawn low over the mountains, and goes out in the earth\'s shadow before it is down again', () => {
    const s = blankStreak()
    const seen = each(0, SATELLITE.every, 0.25).filter((t) => satellite(t, s))
    const glows = seen.map((t) => (satellite(t, s), { glow: s.glow, up: height(s.head) }))
    for (const g of glows) if (g.up < FLOOR) expect(g.glow).toBe(0)
    expect(Math.max(...glows.map((g) => g.glow))).toBeGreaterThan(0.4)
    const lastLit = glows.findLastIndex((g) => g.glow > 0.01)
    expect(lastLit).toBeLessThan(glows.length * 0.92)
    expect(glows[lastLit].up).toBeGreaterThan(FLOOR)
  })
})

describe('everything that crosses the sky', () => {
  it('is nothing where no shooting stars are afforded', () => {
    expect(streaksFor(0)).toBe(0)
    for (const t of each(0, 400, 1)) expect(skyEvents(t, 0, true, [])).toBe(0)
  })

  it('never needs more strips than were made for it', () => {
    for (const slots of [3, 6]) {
      const pool = Array.from({ length: streaksFor(slots) }, blankStreak)
      for (const storm of [false, true]) for (const t of each(0, 700, 0.1)) expect(skyEvents(t, slots, storm, pool)).toBeLessThanOrEqual(pool.length)
    }
  })
})

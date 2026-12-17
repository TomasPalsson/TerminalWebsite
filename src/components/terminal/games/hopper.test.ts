import { describe, expect, it, vi } from 'vitest'
import { seededRandom } from '../random'
import type { Button, Input } from './game'
import { RISE, Hopper, gapFor, landed, lavaRise, nextPlatform, widthFor, wrapDelta } from './hopper'

const make = (seed = 1) => {
  const sfx = vi.fn()
  return { game: new Hopper({ random: seededRandom(seed), sfx }), sfx }
}
const input = (...held: Button[]): Input => ({ held: new Set(held), pressed: new Set(held), pointer: null })

/** Heads for the highest ledge it can still get over to before it comes down on that level */
function bot(game: Hopper): Input {
  const away = (p: { x: number }) => Math.abs(wrapDelta(game.px, p.x))
  const arrive = (y: number) => (game.vy + Math.sqrt(Math.max(0, game.vy ** 2 + 1400 * (game.h - y)))) / 700
  const apex = game.h + (Math.max(game.vy, 0) ** 2) / 1400
  const goal = game.plats
    .filter((p) => !p.broken && p.y <= apex - 2 && away(p) - p.w / 2 < 150 * arrive(p.y))
    .sort((a, b) => b.y - a.y || away(a) - away(b))[0]
  const d = goal ? wrapDelta(game.px, goal.x) : 0
  return input(...(d > 3 ? (['right'] as const) : d < -3 ? (['left'] as const) : []))
}

describe('hopper', () => {
  it('keeps the climber safe for the first two seconds, then lava rises on an idle one', () => {
    const { game } = make()
    for (let i = 0; i < 120; i++) game.step(input())
    expect(game.over).toBeNull()
    expect(game.dead).toBe(false)
    for (let i = 0; i < 60 * 12 && !game.over; i++) game.step(input())
    expect(game.over).toBe('lost')
    expect(game.score).toBeLessThan(60)
  })

  it('lets the death animation play before the game is over', () => {
    const { game, sfx } = make()
    while (!game.dead) game.step(input())
    expect(game.over).toBeNull()
    expect(sfx).toHaveBeenCalledWith('buzz')
    for (let i = 0; i < 30; i++) game.step(input())
    expect(game.over).toBeNull()
    for (let i = 0; i < 60; i++) game.step(input())
    expect(game.over).toBe('lost')
  })

  it('lands only when falling onto a ledge from above, and wraps across the edge', () => {
    const p = { y: 50, w: 40 }
    expect(landed(48, 52, 0, p)).toBe(false)
    expect(landed(52, 49, 30, p)).toBe(false)
    expect(landed(50, 46, 10, p)).toBe(true)
    expect(landed(45, 40, 0, p)).toBe(false)
    expect(wrapDelta(315, 5)).toBeCloseTo(10)
    expect(wrapDelta(5, 315)).toBeCloseTo(-10)
  })

  it('wraps the climber round the screen sides', () => {
    const { game } = make()
    for (let i = 0; i < 90; i++) game.step(input('right'))
    expect(game.px).toBeGreaterThanOrEqual(0)
    expect(game.px).toBeLessThan(320)
    expect(game.px).toBeLessThan(150)
  })

  it('makes every ledge reachable from the last, however high', () => {
    const roll = seededRandom(3)
    for (let h = 0; h < 6000; h += 7) {
      const p = nextPlatform(160, h, roll)
      expect(p.y - h).toBeLessThanOrEqual(gapFor(h) + 1e-9)
      expect(p.y - h).toBeLessThan(RISE - 12)
      expect(Math.abs(wrapDelta(160, p.base))).toBeLessThanOrEqual(80)
    }
    expect(widthFor(3000)).toBeLessThan(widthFor(0))
    expect(lavaRise(3000)).toBeGreaterThan(lavaRise(0))
    expect(lavaRise(30000)).toBe(lavaRise(3000))
  })

  it('shows a plain ledge only at first, with no crumbling or moving ones low down', () => {
    const roll = seededRandom(5)
    for (let i = 0; i < 400; i++) expect(['rock', 'spring']).toContain(nextPlatform(160, i % 80, roll).kind)
  })

  it('crumbles a ledge after one bounce, which then cannot be landed on', () => {
    const { game } = make()
    const ledge = nextPlatform(160, 0, () => 0.5)
    Object.assign(ledge, { kind: 'crumble', x: game.px, y: 40 })
    game.plats = [ledge]
    game.h = 41
    game.vy = -100
    game.step(input())
    expect(game.vy).toBeGreaterThan(0)
    for (let i = 0; i < 30; i++) game.step(input())
    expect(ledge.broken).toBe(true)
  })

  it('sends a spring far higher than a plain bounce, and a climb scores its height', () => {
    const { game } = make()
    const ledge = nextPlatform(160, 0, () => 0.5)
    Object.assign(ledge, { kind: 'spring', x: game.px, y: 40 })
    game.plats = [ledge]
    game.h = 41
    game.vy = -100
    game.step(input())
    expect(game.vy).toBeGreaterThan(500)
    for (let i = 0; i < 40; i++) game.step(input())
    expect(game.score).toBeGreaterThan(10)
  })

  it('can be climbed for a long way by something that steers well', () => {
    const { game } = make(4)
    for (let i = 0; i < 60 * 90 && !game.over; i++) game.step(bot(game))
    expect(game.over).toBeNull()
    expect(game.score).toBeGreaterThan(400)
  })
})

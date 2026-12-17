import { describe, expect, it, vi } from 'vitest'
import { seededRandom } from '../random'
import { Defence } from './defence'
import { blastRadius, BLAST_TIME, chainPoints, wavePlan } from './defenceParts'
import { type Button, type Input } from './game'

const start = () => {
  const sfx = vi.fn()
  const game = new Defence({ random: seededRandom(3), sfx })
  const step = (pressed: Button[] = [], pointer: Input['pointer'] = null) => game.step({ held: new Set(), pressed: new Set(pressed), pointer })
  const run = (seconds: number) => {
    for (let i = 0; i < seconds * 60 && !game.over; i++) step()
  }
  return { game, step, run, sfx }
}

/** A warhead that hangs in place long enough to be shot at */
const hang = (game: Defence, x: number, y: number, town = 0) => {
  game.launchWarhead(y, x, town, 1, 99)
  const w = game.warheads.find((h) => h.alive && h.x0 === x && h.y0 === y)!
  w.dur = 1e6
  return w
}

describe('defence', () => {
  it('climbs: more, faster, with ammo that never covers every head', () => {
    const [a, b] = [wavePlan(1), wavePlan(6)]
    expect(b.count).toBeGreaterThan(a.count)
    expect(b.speed).toBeGreaterThan(a.speed)
    expect(b.gap).toBeLessThan(a.gap)
    expect(a.ammo).toBeGreaterThan(a.count)
    expect(b.ammo / b.count).toBeLessThan(a.ammo / a.count)
  })

  it('a blast swells, holds, then fades to nothing; chains pay more each link', () => {
    expect(blastRadius(0, 20)).toBe(0)
    expect(blastRadius(0.4, 20)).toBe(20)
    expect(blastRadius(BLAST_TIME - 0.01, 20)).toBeLessThan(2)
    expect(chainPoints(3)).toBeGreaterThan(chainPoints(2) * 1.4)
  })

  it('sends nothing for the first two seconds, then the first head falls', () => {
    const { game, run } = start()
    run(2)
    expect(game.warheads.some((w) => w.alive)).toBe(false)
    run(0.6)
    expect(game.warheads.some((w) => w.alive)).toBe(true)
  })

  it('fires on the press, spends a round, and blasts where the crosshair was', () => {
    const { game, step, run, sfx } = start()
    const before = game.ammo
    step(['a'])
    expect(game.ammo).toBe(before - 1)
    expect(sfx).toHaveBeenCalledWith('click')
    run(1)
    expect(game.blasts.some((b) => b.alive && Math.abs(b.x - game.cross.x) < 1)).toBe(true)
  })

  it('does nothing but buzz when the rounds are gone, and a click aims at the pointer', () => {
    const { game, step, run, sfx } = start()
    step(['a'], { x: 50, y: 60, down: true })
    expect(game.cross).toEqual({ x: 50, y: 60 })
    game.ammo = 0
    sfx.mockClear()
    run(0.3)
    step(['a'])
    expect(game.shots.some((s) => s.alive && s.x1 !== 50)).toBe(false)
    expect(sfx).toHaveBeenCalledWith('buzz')
  })

  it('scores a kill, and a head caught by a chain blast is worth more', () => {
    const { game, step, run } = start()
    hang(game, 187, 100)
    hang(game, 170, 100)
    step(['a'], { x: 150, y: 100, down: true })
    run(1.2)
    // 25 for the first, 50 for the one the first one's blast caught
    expect(game.score).toBe(75)
    expect(game.warheads.some((w) => w.alive)).toBe(false)
  })

  it('a landing warhead razes its town, and the last one lets the death play out before it is over', () => {
    const { game, run } = start()
    for (let t = 0; t < 5; t++) hang(game, 20 + t * 40, 100, t).dur = 0.01
    run(0.1)
    expect(game.towns.filter((t) => t.alive)).toHaveLength(1)
    hang(game, 300, 100, 5).dur = 0.01
    run(0.1)
    expect(game.towns.some((t) => t.alive)).toBe(false)
    expect(game.over).toBeNull()
    run(2.5)
    expect(game.over).toBe('lost')
  })

  it('clearing a wave pays for what is left and starts the next with full ammo', () => {
    const { game, step, run } = start()
    run(2.2)
    game.towns[0].alive = false
    game.towns[3].alive = false
    game.ammo = 7
    Object.assign(game, { toSpawn: 0, kills: 1 })
    game.warheads.forEach((w) => (w.alive = false))
    step()
    // 7 rounds * 5 + 4 towns * 20
    expect(game.score).toBe(115)
    run(3)
    expect(game.wave).toBe(2)
    expect(game.ammo).toBe(wavePlan(2).ammo)
  })

  it('a wave nobody shot at pays no bonus, so standing still cannot farm points', () => {
    const { game, step, run } = start()
    run(2.2)
    Object.assign(game, { toSpawn: 0 })
    game.warheads.forEach((w) => (w.alive = false))
    step()
    expect(game.score).toBe(0)
  })
})

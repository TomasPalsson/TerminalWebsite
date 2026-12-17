import { describe, expect, it, vi } from 'vitest'
import { seededRandom } from '../random'
import type { Button } from './game'
import { Runner, gapAfter, hits, ravenChance, speedAt } from './runner'

const IDLE = { held: new Set<Button>(), pressed: new Set<Button>(), pointer: null }
const start = (seed = 5) => {
  const sfx = vi.fn()
  return { game: new Runner({ random: seededRandom(seed), sfx }), sfx }
}

/** A player who jumps (holding) at rocks and ducks under ravens, `lead` seconds ahead of them */
function play(game: Runner, seconds: number, hold = 0.38) {
  let holding = 0
  const seen = new Set<string>()
  for (let i = 0; i < seconds * 60 && !game.over; i++) {
    const next = game.obstacles.find((o) => o.x + o.w > 60)
    const near = next ? next.x - 78 < game.speed * (next.kind === 'rock' ? 0.2 : 0.35) : false
    if (next) seen.add(next.kind)
    const pressed = new Set<Button>()
    if (next?.kind === 'rock' && near && game.height === 0 && holding <= 0) {
      pressed.add('a')
      holding = hold
    }
    const held = new Set<Button>(holding > 0 ? ['a'] : [])
    if (next?.kind === 'raven' && near) held.add('down')
    holding -= 1 / 60
    game.step({ held, pressed, pointer: null })
  }
  return seen
}

describe('runner', () => {
  it('speeds up, then levels off, and ravens wait for a calm opening', () => {
    expect(speedAt(30)).toBeGreaterThan(speedAt(0))
    expect(speedAt(1000)).toBe(speedAt(5000))
    expect(ravenChance(5)).toBe(0)
    expect(ravenChance(60)).toBeGreaterThan(ravenChance(13))
  })

  it('leaves at least 0.85 s of running between obstacles at any speed', () => {
    ;[speedAt(0), speedAt(40), speedAt(1000)].forEach((s) => expect(gapAfter(s, 0)).toBeGreaterThanOrEqual(s * 0.85))
  })

  it('keeps the first two seconds clear: the first obstacle is still far off', () => {
    const { game } = start()
    for (let i = 0; i < 120; i++) game.step(IDLE)
    expect(game.over).toBeNull()
    expect(game.obstacles.every((o) => o.x > 200)).toBe(true)
  })

  it('scores distance run, and stops counting once it is lost', () => {
    const { game } = start()
    play(game, 5)
    const early = game.score
    expect(early).toBeGreaterThan(30)
    play(game, 10)
    expect(game.score).toBeGreaterThan(early)
  })

  it('loses by standing still, after a short fall, with the buzz', () => {
    const { game, sfx } = start()
    let hitAt = -1
    for (let i = 0; i < 900 && !game.over; i++) {
      game.step(IDLE)
      if (hitAt < 0 && sfx.mock.calls.some(([n]) => n === 'buzz')) hitAt = i
    }
    expect(hitAt).toBeGreaterThan(0)
    expect(game.over).toBe('lost')
    const frozen = game.score
    game.step(IDLE)
    expect(game.score).toBe(frozen)
  })

  it('does not end the instant it hits: the fall plays out first', () => {
    const { game, sfx } = start()
    while (!sfx.mock.calls.some(([n]) => n === 'buzz')) game.step(IDLE)
    expect(game.over).toBeNull()
  })

  it('can always be cleared: a player who jumps and ducks on time survives 90 s, ravens included', () => {
    ;[1, 2, 3, 4].forEach((seed) => {
      const { game } = start(seed)
      const seen = play(game, 90)
      expect(game.over, `seed ${seed}`).toBeNull()
      expect(seen.has('raven')).toBe(true)
    })
  })

  it('ducking passes under a raven that standing hits; a held jump rises higher than a tap', () => {
    const raven = { kind: 'raven' as const, x: 60, w: 28, h: 14 }
    expect(hits(0, false, raven)).toBe(true)
    expect(hits(0, true, raven)).toBe(false)
    const apex = (hold: boolean) => {
      const { game } = start()
      let top = 0
      for (let i = 0; i < 90; i++) {
        game.step({ held: new Set<Button>(hold ? ['a'] : []), pressed: new Set<Button>(i === 0 ? ['a'] : []), pointer: null })
        top = Math.max(top, game.height)
      }
      return top
    }
    expect(apex(true)).toBeGreaterThan(apex(false) + 20)
    expect(apex(false)).toBeGreaterThan(34)
  })
})

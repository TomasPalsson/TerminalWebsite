import { describe, expect, it, vi } from 'vitest'
import { seededRandom } from '../random'
import type { Button, Input } from './game'
import { Invaders, invaders, stepTime } from './invaders'
import { COLS, Shields } from './invadersParts'

const start = (seed = 1) => {
  const sfx = vi.fn()
  const game = new Invaders({ random: seededRandom(seed), sfx })
  const press = (...buttons: Button[]): Input => ({ held: new Set(), pressed: new Set(buttons), pointer: null })
  const run = (seconds: number, input: (game: Invaders) => Input = () => press()) => {
    for (let i = 0; i < seconds * 60 && !game.over; i++) game.step(input(game))
  }
  return { game, run, sfx, press }
}

/** A player that lines up under the nearest live alien, fires, and steps out of the way of bombs */
const sharpshooter = (game: Invaders): Input => {
  let target = -1
  for (let i = 0; i < game.rows * COLS; i++) {
    if (!game.alive[i]) continue
    const x = game.ox + (i % COLS) * 26 + 10
    if (target < 0 || Math.abs(x - game.shipX) < Math.abs(target - game.shipX)) target = x
  }
  const held = new Set<Button>(['a'])
  const threat = game.bombs.find((b) => Math.abs(b.x - game.shipX) < 14 && b.y > 120)
  if (threat) target = game.shipX + (threat.x > game.shipX ? -40 : 40)
  if (target - game.shipX > 3) held.add('right')
  if (game.shipX - target > 3) held.add('left')
  return { held, pressed: new Set(), pointer: null }
}

describe('invaders', () => {
  it('scores the bottom row at 10 when the first shot lands', () => {
    const { game, run, press, sfx } = start()
    game.step(press('a'))
    run(1)
    expect(game.score).toBe(10)
    expect(sfx).toHaveBeenCalledWith('blip')
  })

  it('leaves the first seconds quiet: no bombs, no lost life', () => {
    const { game, run } = start()
    run(1.4)
    expect(game.bombs).toHaveLength(0)
    expect(game.lives).toBe(3)
  })

  it('keeps at most two shots in the air however hard the button is held', () => {
    const { game, run } = start()
    let most = 0
    run(0.6, () => {
      most = Math.max(most, game.bullets.length)
      return { held: new Set<Button>(['a']), pressed: new Set<Button>(['a']), pointer: null }
    })
    expect(most).toBe(2)
  })

  it('marches to the wall, then drops a row and turns back', () => {
    const { game, run } = start()
    const top = game.oy
    let farRight = 0
    run(25, () => {
      farRight = Math.max(farRight, game.ox + 8 * 26 + 20)
      return { held: new Set(), pressed: new Set(), pointer: null }
    })
    expect(farRight).toBeLessThanOrEqual(314)
    expect(game.oy).toBeGreaterThan(top)
    expect(game.ox).toBeLessThan(farRight - 8 * 26 - 20 + 1)
  })

  it('speeds up as aliens thin out and as waves climb', () => {
    expect(stepTime(5, 36, 1)).toBeLessThan(stepTime(36, 36, 1))
    expect(stepTime(36, 36, 4)).toBeLessThan(stepTime(36, 36, 1))
    expect(stepTime(1, 36, 9)).toBeGreaterThanOrEqual(0.025)
  })

  it('clears a wave, starts the next one harder, and keeps the score', () => {
    const { game, run } = start()
    run(120, sharpshooter)
    expect(game.wave).toBeGreaterThanOrEqual(2)
    expect(game.score).toBeGreaterThanOrEqual(36 * 10)
  })

  it('loses all lives if nobody defends, after the death animation', () => {
    const { game, run, sfx } = start()
    run(0.5)
    run(300)
    expect(game.over).toBe('lost')
    expect(game.lives).toBeLessThanOrEqual(0)
    expect(sfx).toHaveBeenCalledWith('buzz')
  })

  it('does not end the game on the very step of a hit', () => {
    const { game, run } = start()
    run(300, () => {
      expect(game.over === 'lost' && game.lives > 0).toBe(false)
      return { held: new Set(), pressed: new Set(), pointer: null }
    })
    expect(game.over).toBe('lost')
  })

  it('bunkers crumble where hit and bullets sweep through fast', () => {
    const shields = new Shields()
    expect(shields.solid(40, 186)).toBe(true)
    expect(shields.crash(40, 150, 200)).toBeGreaterThan(0)
    shields.erode(40, 186, seededRandom(3))
    expect(shields.solid(40, 186)).toBe(false)
    expect(shields.solid(40, 150)).toBe(false)
  })

  it('has an icon', () => {
    expect(invaders.id).toBe('invaders')
  })
})

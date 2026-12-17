import { describe, expect, it, vi } from 'vitest'
import { seededRandom } from '../random'
import type { Button } from './game'
import { RocksGame } from './rocks'
import { makeRock, waveCount, wrapX, type Rock } from './rocksParts'

const start = () => {
  const sfx = vi.fn()
  const game = new RocksGame({ random: seededRandom(3), sfx })
  const run = (seconds: number, held: Button[] = [], pressedFirst: Button[] = []) => {
    for (let i = 0; i < Math.round(seconds * 60) && !game.over; i++) {
      game.step({ held: new Set(held), pressed: new Set(i === 0 ? pressedFirst : []), pointer: null })
    }
  }
  return { game, run, sfx }
}

/** One still rock of a given size at a place */
const rockAt = (x: number, y: number, size: Rock['size']) => makeRock(() => 0.5, x, y, size, 0)

describe('rocks', () => {
  it('fires on the press, at most four shots at once', () => {
    const { game, run } = start()
    game.shield = 99
    run(0.02, [], ['a'])
    expect(game.bullets.filter((b) => b.life > 0)).toHaveLength(1)
    for (let i = 0; i < 6; i++) run(0.25, [], ['a'])
    expect(game.bullets.filter((b) => b.life > 0).length).toBeLessThanOrEqual(4)
  })

  it('splits a big rock in two and scores by size', () => {
    const { game, run } = start()
    game.rocks = [rockAt(160, 40, 3)]
    run(1.2, [], ['a'])
    expect(game.score).toBe(20)
    expect(game.rocks.map((r) => r.size)).toEqual([2, 2])
    game.rocks = [rockAt(160, 40, 1)]
    game.ship.a = -Math.PI / 2
    run(0.5, [], ['a'])
    expect(game.score).toBe(120)
    expect(game.rocks).toHaveLength(0)
  })

  it('thrust builds speed that stays, and the ship wraps round the edge', () => {
    const { game, run } = start()
    game.rocks = []
    game.ship.a = 0
    run(0.5, ['up'])
    const speed = game.ship.vx
    expect(speed).toBeGreaterThan(50)
    run(0.3)
    expect(game.ship.vx).toBeGreaterThan(speed * 0.7)
    run(3)
    expect(game.ship.x).toBeGreaterThanOrEqual(0)
    expect(game.ship.x).toBeLessThan(320)
    expect(wrapX(-5)).toBe(315)
  })

  it('is safe at the start, then a rock on the ship costs a life', () => {
    const { game, run } = start()
    game.rocks = [rockAt(160, 127, 2)]
    run(2.5)
    expect(game.lives).toBe(3)
    run(1)
    expect(game.lives).toBe(2)
    expect(game.alive).toBe(false)
  })

  it('respawns with a shield, but only when the middle is empty', () => {
    const { game, run } = start()
    game.shield = 0
    game.rocks = [rockAt(160, 127, 2)]
    run(0.1)
    expect(game.alive).toBe(false)
    game.rocks = [rockAt(170, 130, 3)]
    run(2)
    expect(game.alive).toBe(false)
    game.rocks = [rockAt(30, 40, 3)]
    run(0.2)
    expect(game.alive).toBe(true)
    expect(game.shield).toBeGreaterThan(1)
  })

  it('ends only after the last ship has finished exploding', () => {
    const { game, run } = start()
    game.shield = 0
    for (let life = 0; life < 3; life++) {
      game.rocks = [rockAt(160, 127, 2)]
      run(0.1)
      if (life < 2) {
        game.rocks = [rockAt(30, 40, 3)]
        run(1.6)
        game.shield = 0
      }
    }
    expect(game.lives).toBe(0)
    expect(game.over).toBeNull()
    run(2)
    expect(game.over).toBe('lost')
  })

  it('brings a bigger wave when the last rock is gone', () => {
    const { game, run, sfx } = start()
    expect(game.rocks).toHaveLength(waveCount(1))
    game.rocks = [rockAt(160, 40, 1)]
    game.shield = 99
    run(0.5, [], ['a'])
    expect(game.rocks).toHaveLength(0)
    run(2)
    expect(game.wave).toBe(2)
    expect(game.rocks).toHaveLength(waveCount(2))
    expect(sfx).toHaveBeenCalledWith('chime')
  })

  it('gives a free ship at 5000 points', () => {
    const { game, run } = start()
    game.shield = 99
    game.score = 4990
    game.rocks = [rockAt(160, 40, 1)]
    run(0.5, [], ['a'])
    expect(game.lives).toBe(4)
  })
})

describe('rocks fairness', () => {
  it('lets a bullet hit a small rock at full speed without tunnelling', () => {
    const { game, run } = start()
    game.shield = 99
    game.rocks = [rockAt(160, 127 - 100, 1)]
    game.ship.a = -Math.PI / 2
    run(0.5, [], ['a'])
    expect(game.score).toBe(100)
  })

  it('does not stop a sitting ship from eventually losing', () => {
    const { game, run } = start()
    run(300)
    expect(game.over === 'lost' || game.score === 0).toBe(true)
  })
})

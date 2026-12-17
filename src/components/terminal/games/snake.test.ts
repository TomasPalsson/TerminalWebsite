import { describe, expect, it, vi } from 'vitest'
import { seededRandom } from '../random'
import type { Button } from './game'
import { snake } from './snake'

const start = () => {
  const sfx = vi.fn()
  const game = snake.create({ random: seededRandom(1), sfx })
  const run = (seconds: number, ...buttons: Button[]) => {
    for (let i = 0; i < seconds * 60 && !game.over; i++) game.step({ held: new Set(), pressed: new Set(i === 0 ? buttons : []), pointer: null })
  }
  return { game, run, sfx }
}

describe('snake', () => {
  it('eats the apple straight ahead', () => {
    const { game, run, sfx } = start()
    run(1.4)
    expect(game.score).toBe(1)
    expect(sfx).toHaveBeenCalledWith('beep')
  })

  it('dies at the wall', () => {
    const { game, run } = start()
    run(0.2, 'up')
    run(3)
    expect(game.over).toBe('lost')
  })

  it('ignores a turn straight back', () => {
    const { game, run } = start()
    run(0.5, 'left')
    expect(game.over).toBeNull()
  })
})

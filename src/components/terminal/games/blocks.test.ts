import { describe, expect, it, vi } from 'vitest'
import { seededRandom } from '../random'
import { Blocks } from './blocks'
import { H, W, fallEvery, levelOf, newPiece, shuffledBag, turned } from './blocksParts'
import type { Button, Input } from './game'

const input = (pressed: Button[] = [], held: Button[] = []): Input => ({ held: new Set(held), pressed: new Set(pressed), pointer: null })

const start = () => {
  const sfx = vi.fn()
  const game = new Blocks({ random: seededRandom(3), sfx })
  const run = (seconds: number, held: Button[] = [], pressed: Button[] = []) => {
    for (let i = 0; i < Math.round(seconds * 60) && !game.over; i++) game.step(input(i === 0 ? pressed : [], held))
  }
  return { game, run, sfx }
}

const filled = (game: Blocks) => game.grid.filter(Boolean).length

describe('blocks', () => {
  it('speeds up every ten lines, to a floor', () => {
    expect([0, 9, 10, 25].map(levelOf)).toEqual([1, 1, 2, 3])
    expect(fallEvery(2)).toBeLessThan(fallEvery(1))
    expect(fallEvery(99)).toBe(0.05)
  })

  it('deals every piece once per bag', () => {
    const random = seededRandom(5)
    expect([...shuffledBag(random)].sort()).toEqual([0, 1, 2, 3, 4, 5, 6])
    expect([...shuffledBag(random)].sort()).toEqual([0, 1, 2, 3, 4, 5, 6])
  })

  it('kicks a turn off the wall instead of refusing it', () => {
    const empty = new Uint8Array(W * H)
    const upright = turned(empty, newPiece(0))
    expect(upright).not.toBeNull()
    const flat = turned(empty, { ...(upright as NonNullable<typeof upright>), x: 7 })
    expect(flat?.x).toBe(6)
  })

  it('hard drop lands the piece on the floor with a thud', () => {
    const { game, run, sfx } = start()
    run(0.3)
    run(0.02, [], ['a'])
    expect(filled(game)).toBe(4)
    expect(sfx).toHaveBeenCalledWith('thud')
    expect(game.grid.subarray((H - 1) * W).some(Boolean)).toBe(true)
  })

  it('scores lines times level and levels up on the tenth line', () => {
    const { game, run, sfx } = start()
    game.grid.fill(1, (H - 1) * W, H * W)
    game.grid.fill(0, (H - 1) * W + 3, (H - 1) * W + 7)
    game.piece = newPiece(0)
    game.lines = 9
    run(0.3)
    run(0.02, [], ['a'])
    run(0.5)
    expect([game.lines, game.score, game.level]).toEqual([10, 1, 2])
    expect(sfx).toHaveBeenCalledWith('chime')
    expect(filled(game)).toBe(0)
  })

  it('pays double lines at level two', () => {
    const { game, run } = start()
    ;[H - 2, H - 1].forEach((r) => {
      game.grid.fill(1, r * W, r * W + W)
      game.grid.fill(0, r * W + 4, r * W + 6)
    })
    game.piece = newPiece(1)
    game.lines = 10
    run(0.3)
    run(0.02, [], ['a'])
    run(0.5)
    expect(game.score).toBe(4)
  })

  it('is lost, after a short animation, when a new piece has no room', () => {
    const { game, run, sfx } = start()
    for (let r = 1; r < H; r++) game.grid.fill(1, r * W, r * W + W - 1)
    game.piece = newPiece(0)
    run(0.3)
    run(0.02, [], ['a'])
    run(0.3)
    expect(game.over).toBeNull()
    run(1)
    expect(game.over).toBe('lost')
    expect(sfx).toHaveBeenCalledWith('buzz')
  })

  it('slides once on the press and repeats after a delay', () => {
    const { game, run } = start()
    const x = game.piece.x
    run(0.02, ['left'], ['left'])
    expect(game.piece.x).toBe(x - 1)
    run(0.1, ['left'])
    expect(game.piece.x).toBe(x - 1)
    run(0.6, ['left'])
    expect(game.piece.x).toBe(0)
  })

  it('does not carry a held down into the next piece', () => {
    const { game, run } = start()
    run(0.1)
    for (let i = 0; i < 300 && filled(game) === 0; i++) run(0.02, ['down'])
    expect(filled(game)).toBe(4)
    run(0.3, ['down'])
    expect(game.piece.y).toBeLessThanOrEqual(1)
  })

  it('ends on its own when nobody plays', () => {
    const { game, run } = start()
    run(180)
    expect(game.over).toBe('lost')
  })
})

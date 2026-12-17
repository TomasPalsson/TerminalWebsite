import { describe, expect, it, vi } from 'vitest'
import { seededRandom } from '../random'
import type { Button } from './game'
import { Twenty48, hasMoves, slideLine } from './twenty48'

const env = () => ({ random: seededRandom(3), sfx: vi.fn() })
const idle = { held: new Set<Button>(), pressed: new Set<Button>(), pointer: null }

const rig = (start?: number[]) => {
  const e = env()
  const game = new Twenty48(e, start)
  const run = (seconds: number, ...buttons: Button[]) => {
    for (let i = 0; i < seconds * 60 && !game.over; i++) game.step({ ...idle, pressed: new Set(i === 0 ? buttons : []) })
  }
  return { game, run, sfx: e.sfx }
}
const count = (cells: number[]) => cells.filter(Boolean).length

describe('slideLine', () => {
  it('merges each pair once and scores the new tile', () => {
    expect(slideLine([1, 1, 1, 1])).toMatchObject({ out: [2, 2, 0, 0], gain: 8 })
  })

  it('does not chain a fresh tile into the next one', () => {
    expect(slideLine([1, 1, 2, 0])).toMatchObject({ out: [2, 2, 0, 0], gain: 4 })
  })

  it('reports where each tile went', () => {
    expect(slideLine([0, 3, 0, 3]).dest).toEqual([-1, 0, -1, 0])
  })
})

describe('twenty48', () => {
  it('starts with two tiles', () => {
    expect(count(rig().game.cells)).toBe(2)
  })

  it('scores a merge and spawns one new tile', () => {
    const { game, run, sfx } = rig([1, 1, 0, 0, ...Array(12).fill(0)])
    run(0.3, 'left')
    expect(game.score).toBe(4)
    expect(count(game.cells)).toBe(2)
    expect(sfx).toHaveBeenCalledWith('beep')
  })

  it('a move that changes nothing spawns nothing', () => {
    const { game, run } = rig([1, 0, 0, 0, ...Array(12).fill(0)])
    run(0.3, 'left')
    expect(count(game.cells)).toBe(1)
  })

  it('wins on reaching 2048', () => {
    const { game, run } = rig([10, 10, ...Array(14).fill(0)])
    run(0.3, 'left')
    expect(game.over).toBeNull()
    run(2)
    expect(game.over).toBe('won')
  })

  it('loses when the board is full and nothing can merge', () => {
    const full = [1, 2, 1, 2, 2, 1, 2, 1, 1, 2, 1, 2, 2, 1, 2, 1]
    expect(hasMoves(full)).toBe(false)
    const { game, run } = rig(full)
    run(2)
    expect(game.over).toBe('lost')
  })

  it('a full board with one pair left to merge is still alive', () => {
    const full = [1, 1, 3, 2, 2, 3, 2, 3, 3, 2, 3, 2, 2, 3, 2, 3]
    expect(hasMoves(full)).toBe(true)
    const { game, run } = rig(full)
    run(2)
    expect(game.over).toBeNull()
  })
})

describe('twenty48 idle and feel', () => {
  it('an idle player stalls harmlessly and never ends', () => {
    const { game, run } = rig()
    run(120)
    expect(game.over).toBeNull()
    expect(count(game.cells)).toBe(2)
  })

  it('a move pressed mid-slide is taken, not lost', () => {
    const { game, run } = rig([1, 1, 0, 0, ...Array(12).fill(0)])
    run(0.01, 'left')
    run(0.3, 'down')
    expect(game.score).toBe(4)
    expect(game.cells[12]).toBe(2)
  })
})

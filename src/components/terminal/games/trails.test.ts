import { describe, expect, it, vi } from 'vitest'
import { seededRandom } from '../random'
import { TICK, type Button, type Input } from './game'
import { Duel } from './trails'
import { COLS, Grid, chooseTurn, doomed, type Dir } from './trailsParts'

const env = () => ({ random: seededRandom(3), sfx: vi.fn() })
const straight = () => 1 as Dir

const input = (...buttons: Button[]): Input => ({ held: new Set(buttons), pressed: new Set(), pointer: null })

/** A duel whose computer rider just drives straight, set up at the given spots */
const duel = (player: [number, number, Dir], cpu: [number, number, Dir]) => {
  const d = new Duel(env(), straight)
  d.arrange({ x: player[0], y: player[1], dir: player[2] }, { x: cpu[0], y: cpu[1], dir: cpu[2] })
  return d
}

const run = (d: Duel, seconds: number, ...held: Button[]) => {
  for (let i = 0; i < seconds / TICK && !d.over; i++) d.step(input(...held))
}

/** Plays until the round is over and its pause has ended */
const settle = (d: Duel) => {
  for (let i = 0; i < 600 && d.phase !== 'crash'; i++) d.step(input())
  for (let i = 0; i < 600 && d.phase === 'crash' && !d.over; i++) d.step(input())
}

/** One round the player wins: the computer drives into the right wall first */
const winRound = (d: Duel) => {
  d.arrange({ x: 5, y: 5, dir: 2 }, { x: 30, y: 10, dir: 1 })
  settle(d)
}

const loseRound = (d: Duel) => {
  d.arrange({ x: 30, y: 10, dir: 1 }, { x: 5, y: 5, dir: 2 })
  settle(d)
}

describe('trails rules', () => {
  it('crashes a rider who drives into a wall or a trail, and both when they share a cell', () => {
    const grid = new Grid()
    grid.mark(6, 5, 1)
    expect(doomed(grid, [{ x: 5, y: 5, dir: 1 }, { x: 10, y: 10, dir: 1 }])).toEqual([true, false])
    expect(doomed(grid, [{ x: COLS - 1, y: 3, dir: 1 }])).toEqual([true])
    expect(doomed(grid, [{ x: 10, y: 10, dir: 1 }, { x: 12, y: 10, dir: 3 }])).toEqual([true, true])
  })

  it('steers the computer away from a wall and out of a dead end', () => {
    const level = 4
    const grid = new Grid()
    const foe = { x: 30, y: 20, dir: 3 as Dir }
    expect(chooseTurn(grid, { x: COLS - 1, y: 10, dir: 1 }, foe, level, () => 0.5)).not.toBe(1)
    // A pocket above the rider, walled in on three sides
    ;[[9, 9], [11, 9], [10, 8]].forEach(([x, y]) => grid.mark(x, y, 1))
    expect(chooseTurn(grid, { x: 10, y: 10, dir: 1 }, foe, level, () => 0.5)).not.toBe(0)
  })

  it('gives the round to the rider left alive, and nothing to the one who crashed', () => {
    const lost = duel([30, 10, 1], [5, 20, 1])
    run(lost, 3)
    expect(lost.phase).toBe('crash')
    expect(lost.wins).toEqual([0, 1])
    expect(lost.score).toBe(0)
    const won = duel([5, 5, 2], [30, 10, 1])
    run(won, 4)
    expect(won.wins).toEqual([1, 0])
    expect(won.score).toBeGreaterThanOrEqual(100)
  })

  it('starts the next round after a short pause, with a fresh arena', () => {
    const d = duel([30, 10, 1], [5, 20, 1])
    run(d, 3)
    expect(d.player.len).toBeGreaterThan(5)
    run(d, 1.5)
    expect(d.phase).toBe('count')
    expect(d.player.len).toBe(1)
    expect(d.over).toBeNull()
  })

  it('wins the match on the third round and adds a bonus', () => {
    const d = duel([5, 5, 2], [30, 10, 1])
    winRound(d)
    winRound(d)
    expect(d.over).toBeNull()
    winRound(d)
    expect(d.over).toBe('won')
    expect(d.score).toBeGreaterThanOrEqual(600)
  })

  it('loses the match on the computer\'s third round', () => {
    const d = duel([30, 10, 1], [5, 5, 2])
    ;[1, 2, 3].forEach(() => loseRound(d))
    expect(d.over).toBe('lost')
    expect(d.score).toBe(0)
  })

  it('takes two quick turns in a row, and never a turn straight back', () => {
    const d = duel([20, 14, 1], [5, 25, 1])
    run(d, 1.6)
    d.step({ held: new Set(), pressed: new Set<Button>(['left', 'up', 'down']), pointer: null })
    expect(d.player.turns).toEqual([0])
    run(d, 0.4)
    expect(d.player.dir).toBe(0)
  })

  it('burns the boost reserve, goes faster, and stops when it runs dry', () => {
    const plain = duel([2, 10, 1], [5, 25, 1])
    const fast = duel([2, 10, 1], [5, 25, 1])
    run(plain, 1.5 + 1)
    run(fast, 1.5)
    run(fast, 1, 'a')
    expect(fast.player.x - plain.player.x).toBeGreaterThan(4)
    expect(fast.reserve).toBeLessThan(0.8)
    run(fast, 1.2, 'a')
    expect(fast.reserve).toBeLessThan(0.25)
    expect(fast.boosting).toBe(false)
  })
})

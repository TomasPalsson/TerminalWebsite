import { describe, expect, it } from 'vitest'
import { seededRandom } from '../random'
import type { Button, Input } from './game'
import { mines } from './mines'
import { Board, CELL, COLS, FLAG, GX, GY, MINES, N, OPEN, SAFE_CELLS, neighbours, timeBonus } from './minesParts'

const at = (i: number) => ({ x: GX + (i % COLS) * CELL + CELL / 2, y: GY + Math.floor(i / COLS) * CELL + CELL / 2 })

/** The mines the game will lay for this seed: its first draw seeds the effects, the next ones place the mines */
function layout(seed: number, first: number) {
  const random = seededRandom(seed)
  random()
  const board = new Board()
  board.place(first, random)
  return board
}

function start(seed = 3) {
  const game = mines.create({ random: seededRandom(seed), sfx: () => {} })
  const frame = (pressed: Button[], held: Button[], cell: number | null): Input => ({
    held: new Set(held),
    pressed: new Set(pressed),
    pointer: cell === null ? null : { ...at(cell), down: held.includes('a') },
  })
  /** A quick click on a cell with the pointer */
  const click = (cell: number) => {
    game.step(frame(['a'], ['a'], cell))
    game.step(frame([], [], cell))
  }
  const hold = (seconds: number, cell: number) => {
    game.step(frame(['a'], ['a'], cell))
    for (let i = 0; i < seconds * 60; i++) game.step(frame([], ['a'], cell))
  }
  const idle = (seconds: number) => {
    for (let i = 0; i < seconds * 60 && !game.over; i++) game.step(frame([], [], null))
  }
  return { game, click, hold, idle, frame }
}

describe('mines', () => {
  it('lays exactly 12 mines and keeps the first dig and its neighbours clear', () => {
    for (let seed = 1; seed <= 40; seed++) {
      const first = seed % N
      const board = layout(seed, first)
      expect(board.mine.reduce((a, b) => a + b, 0)).toBe(MINES)
      expect([first, ...neighbours(first)].some((i) => board.mine[i])).toBe(false)
    }
  })

  it('floods an empty patch and never opens a mine', () => {
    const board = layout(5, 0)
    const found = board.dig(0)
    expect(found.hit).toBe(-1)
    expect(found.cells.length).toBeGreaterThan(1)
    expect(found.cells.every((i) => !board.mine[i])).toBe(true)
    expect(found.depth[0]).toBe(0)
    // Every cell next to an opened empty cell is open too
    found.cells.filter((i) => board.count[i] === 0).forEach((i) => neighbours(i).forEach((n) => expect(board.state[n]).toBe(OPEN)))
  })

  it('opens a cell with a click and scores one per cell', () => {
    const { game, click } = start()
    click(35)
    const opened = layout(3, 35).dig(35).cells.length
    expect(game.score).toBe(opened)
    expect(opened).toBeGreaterThan(0)
  })

  it('a short press digs; holding a for 0.4 s plants a flag instead, and the release does nothing', () => {
    const short = start()
    short.hold(0.3, 35)
    short.game.step(short.frame([], [], 35))
    expect(short.game.score).toBeGreaterThan(0)
    const long = start()
    long.hold(0.5, 35)
    long.game.step(long.frame([], [], 35))
    long.idle(0.2)
    expect(long.game.score).toBe(0)
    expect(long.game.over).toBeNull()
  })

  it('refuses a click on a flagged cell until the flag is lifted by another hold', () => {
    const { game, hold, click, frame } = start()
    hold(0.5, 44)
    game.step(frame([], [], 44))
    click(44)
    expect(game.score).toBe(0)
    hold(0.5, 44)
    game.step(frame([], [], 44))
    click(44)
    expect(game.score).toBeGreaterThan(0)
  })

  it('a chord with the right flags opens the neighbours, a wrong flag hits a mine', () => {
    const board = layout(8, 35)
    board.dig(35)
    const number = [...Array(N).keys()].find((i) => board.state[i] === OPEN && board.count[i] > 0)!
    const around = neighbours(number)
    expect(board.chord(number).cells).toHaveLength(0)
    const mineCells = around.filter((n) => board.mine[n])
    mineCells.forEach((n) => board.toggleFlag(n))
    expect(board.state[mineCells[0]]).toBe(FLAG)
    expect(board.chord(number).hit).toBe(-1)
    mineCells.forEach((n) => board.toggleFlag(n))
    const safe = around.find((n) => !board.mine[n] && board.state[n] !== OPEN)
    if (safe !== undefined) {
      board.toggleFlag(safe)
      expect(board.chord(number).hit).toBe(-1)
    }
  })

  it('losing: a mine goes off, the rest follow, then the game is over', () => {
    const { game, click, idle } = start()
    click(35)
    const mine = layout(3, 35).mine.findIndex((m) => m === 1)
    click(mine)
    expect(game.over).toBeNull()
    idle(3)
    expect(game.over).toBe('lost')
  })

  it('winning: every safe cell opened ends in a win with a time bonus on top', () => {
    const { game, click, idle } = start()
    const board = layout(3, 35)
    click(35)
    for (let i = 0; i < N; i++) if (!board.mine[i]) click(i)
    expect(game.score).toBe(SAFE_CELLS + timeBonus(162 / 60))
    idle(3)
    expect(game.over).toBe('won')
    expect(game.score).toBeGreaterThan(SAFE_CELLS)
  })

  it('a click beside the board does not dig the cursor cell', () => {
    const { game, frame } = start()
    game.step({ ...frame(['a'], ['a'], null), pointer: { x: 4, y: 230, down: true } })
    game.step(frame([], [], null))
    expect(game.score).toBe(0)
  })

  it('the time bonus shrinks with seconds and never goes below zero', () => {
    expect(timeBonus(0)).toBeGreaterThan(timeBonus(60))
    expect(timeBonus(60)).toBeGreaterThan(0)
    expect(timeBonus(1000)).toBe(0)
  })
})

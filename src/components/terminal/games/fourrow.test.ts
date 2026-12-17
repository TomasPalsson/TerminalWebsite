import { describe, expect, it, vi } from 'vitest'
import { seededRandom } from '../random'
import { BOARD, CELL, COLS, LEVELS, NODE_CAP, ROWS, TV, YOU, chooseMove, dropRow, matchVerdict, newBoard, winLine, winScore, type Board } from './fourrowParts'
import { fourrow } from './fourrow'
import type { Input } from './game'

/** Board from rows of text, top row first: y = you, r = tv */
function board(...rows: string[]): Board {
  const b = newBoard()
  rows.forEach((row, r) => [...row].forEach((ch, c) => (b[(ROWS - rows.length + r) * COLS + c] = ch === 'y' ? YOU : ch === 'r' ? TV : 0)))
  return b
}

describe('four in row rules', () => {
  it('finds fours in all four directions and names their cells', () => {
    const at = (b: Board, r: number, c: number) => winLine(b, r, c)?.slice().sort((x, y) => x - y)
    expect(at(board('yyyy'), 5, 1)).toEqual([35, 36, 37, 38])
    expect(at(board('y', 'y', 'y', 'y'), 3, 0)).toHaveLength(4)
    expect(at(board('...y', '..yr', '.yrr', 'yrrr'), 2, 3)).toHaveLength(4)
    expect(at(board('y...', 'ry..', 'rry.', 'rrry'), 4, 2)).toHaveLength(4)
    expect(winLine(board('yyy'), 5, 1)).toBeNull()
  })

  it('reports a full column', () => {
    const b = board('y', 'r', 'y', 'r', 'y', 'r')
    expect(dropRow(b, 0)).toBe(-1)
    expect(dropRow(b, 1)).toBe(ROWS - 1)
  })

  it('scores a quick win above a slow one, and a tie goes to the player', () => {
    expect(winScore(4)).toBeGreaterThan(winScore(12))
    expect(winScore(30)).toBe(500)
    expect(matchVerdict(2, 0, 2)).toBe('won')
    expect(matchVerdict(1, 2, 3)).toBe('lost')
    expect(matchVerdict(1, 1, 2)).toBeNull()
    expect(matchVerdict(1, 1, 3)).toBe('won')
  })
})

describe('the television opponent', () => {
  const sharp = { depth: 7, blunder: 0 }

  it('takes a win and blocks a threat', () => {
    expect([0, 4]).toContain(chooseMove(board('.rrr'), TV, sharp, seededRandom(1)).col)
    expect(chooseMove(board('yyy'), TV, sharp, seededRandom(1)).col).toBe(3)
  })

  it('sees a double threat coming and stops it', () => {
    // y on d1 and e1 with c1 and f1 open: playing either side loses to the other
    const b = board('.....', '..yy')
    const col = chooseMove(b, TV, sharp, seededRandom(2)).col
    expect([1, 4]).toContain(col)
  })

  it('stays inside its search budget, even from an empty board', () => {
    const pick = chooseMove(newBoard(), TV, LEVELS[2], seededRandom(3))
    expect(pick.nodes).toBeLessThanOrEqual(NODE_CAP + 1)
    expect(pick.depth).toBeGreaterThanOrEqual(4)
    expect(pick.col).toBeGreaterThanOrEqual(0)
  })

  it('only ever plays an open column', () => {
    const full = newBoard()
    for (let r = 0; r < ROWS; r++) full[r * COLS + 3] = r % 2 ? YOU : TV
    expect(chooseMove(full, TV, sharp, seededRandom(4)).col).not.toBe(3)
  })
})

describe('a match', () => {
  const quiet: Input = { held: new Set(), pressed: new Set(), pointer: null }
  const click = (col: number): Input => ({ held: new Set(), pressed: new Set(['a']), pointer: { x: BOARD.x + col * CELL + 4, y: 100, down: true } })

  it('drops a disc where the pointer is and lets the television answer', () => {
    const sfx = vi.fn()
    const game = fourrow.create({ random: seededRandom(1), sfx })
    game.step(click(0))
    for (let i = 0; i < 180; i++) game.step(quiet)
    expect(sfx).toHaveBeenCalledWith('thud')
    expect(sfx.mock.calls.filter(([n]) => n === 'thud').length).toBe(2)
    expect(game.over).toBeNull()
  })

  it('is lost to the television by a player who never thinks, then ends', () => {
    const game = fourrow.create({ random: seededRandom(4), sfx: () => {} })
    for (let i = 0; i < 60 * 400 && !game.over; i++) game.step(click(i % COLS))
    expect(game.over).toBe('lost')
    expect(game.score).toBeLessThan(1500)
  })
})

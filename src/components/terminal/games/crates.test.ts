import { describe, expect, it, vi } from 'vitest'
import { seededRandom } from '../random'
import { crates } from './crates'
import { Board, LEVELS, parse } from './cratesParts'
import type { Button } from './game'

const DIRS: Button[] = ['left', 'right', 'up', 'down']

/** Breadth-first search over (player, crates): the shortest list of directions, or null */
function solve(rows: readonly string[]): number[] | null {
  const level = parse(rows)
  const key = (b: Board) => `${b.player}:${[...b.crates].sort((x, y) => x - y).join(',')}`
  const start = new Board(level)
  const seen = new Set([key(start)])
  let frontier: { board: Board; path: number[] }[] = [{ board: start, path: [] }]
  while (frontier.length) {
    const next: typeof frontier = []
    for (const { board, path } of frontier) {
      if (board.solved()) return path
      for (let dir = 0; dir < 4; dir++) {
        const b = new Board(level)
        b.crates = [...board.crates]
        b.player = board.player
        if (b.go(dir) === 'blocked' || seen.has(key(b))) continue
        seen.add(key(b))
        next.push({ board: b, path: [...path, dir] })
      }
    }
    frontier = next
  }
  return null
}


function start() {
  const sfx = vi.fn()
  const game = crates.create({ random: seededRandom(1), sfx })
  const press = (...buttons: Button[]) => game.step({ held: new Set(buttons), pressed: new Set(buttons), pointer: null })
  const wait = (seconds: number, ...held: Button[]) => {
    for (let i = 0; i < seconds * 60 && !game.over; i++) game.step({ held: new Set(held), pressed: new Set(), pointer: null })
  }
  const walk = (path: number[]) => path.forEach((dir) => (press(DIRS[dir]), wait(0.05)))
  return { game, sfx, press, wait, walk }
}

describe('crates levels', () => {
  it('has at least eight levels, each with as many crates as marks, and all can be solved', () => {
    expect(LEVELS.length).toBeGreaterThanOrEqual(8)
    LEVELS.forEach((rows) => {
      const level = parse(rows)
      expect(level.crates.length).toBe(level.marks.filter(Boolean).length)
      expect(level.crates.length).toBeGreaterThan(0)
      expect(solve(rows)).not.toBeNull()
    })
  })

  it('gets harder: the best solutions never get much shorter', () => {
    const lengths = LEVELS.map((rows) => solve(rows)?.length ?? 0)
    lengths.forEach((n, i) => i && expect(n).toBeGreaterThanOrEqual(lengths[i - 1]))
  })
})

describe('crates rules', () => {
  it('pushes a crate, and will not push two or push into a wall', () => {
    const board = new Board(parse(['######', '#@$$.#', '######']))
    expect(board.go(1)).toBe('blocked')
    const next = new Board(parse(['#####', '#@$.#', '#####']))
    expect(next.go(1)).toBe('push')
    expect(next.go(1)).toBe('blocked')
    expect(next.solved()).toBe(true)
  })

  it('takes steps back one by one, putting a pushed crate where it was', () => {
    const board = new Board(parse(['######', '#@$ .#', '######']))
    board.go(1)
    board.go(1)
    expect(board.undo()).toEqual({ dir: 1, pushed: true })
    expect(board.undo()).toEqual({ dir: 1, pushed: true })
    expect([board.player, board.crates[0]]).toEqual([parse(['######', '#@$ .#', '######']).player, 2 + 1 * 6])
    expect(board.undo()).toBeNull()
  })

  it('scores a level when the last crate lands, then moves to the next', () => {
    const { game, walk, wait } = start()
    walk(solve(LEVELS[0]) ?? [])
    expect(game.score).toBe(100)
    wait(1.5)
    walk(solve(LEVELS[1]) ?? [])
    expect(game.score).toBe(200)
  })

  it('wins after the last level, and ignores moves while the level is cleared', () => {
    const { game, walk, wait, press } = start()
    LEVELS.forEach((rows, i) => {
      walk(solve(rows) ?? [])
      if (i === 0) {
        press('left')
        expect(game.score).toBe(100)
      }
      wait(2)
    })
    expect(game.over).toBe('won')
    expect(game.score).toBe(100 * LEVELS.length)
  })

  it('a takes a step back, and holding a starts the level again without losing score', () => {
    const { game, walk, wait, press } = start()
    walk(solve(LEVELS[0]) ?? [])
    wait(2)
    const solution = solve(LEVELS[1]) ?? []
    walk(solution.slice(0, 3))
    press('a')
    walk(solution.slice(3))
    expect(game.score).toBe(100)
    walk([solution[2]])
    wait(1, 'a')
    walk(solution)
    expect(game.score).toBe(200)
  })
})

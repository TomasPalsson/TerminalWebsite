import { describe, expect, it, vi } from 'vitest'
import { seededRandom } from '../random'
import type { Button, Input } from './game'
import { MuncherGame } from './muncher'
import { COLS, EXIT, EXIT_FIELD, HOME, LAYOUT, START, Mover, field, freshDots, ghostPoints, levelRules } from './muncherParts'

const start = (dots?: Uint8Array) => {
  const sfx = vi.fn()
  const game = new MuncherGame({ random: seededRandom(3), sfx }, dots)
  const run = (seconds: number, ...buttons: Button[]) => {
    for (let i = 0; i < Math.round(seconds * 60) && !game.over; i++) {
      const input: Input = { held: new Set(), pressed: new Set(i === 0 ? buttons : []), pointer: null }
      game.step(input)
    }
  }
  return { game, run, sfx }
}

describe('muncher maze', () => {
  it('is mirror-fair, every dot can be reached, and the ghost pen stays shut to the muncher', () => {
    LAYOUT.forEach((row) => expect(row).toBe([...row].reverse().join('')))
    const reach = field(START, false)
    LAYOUT.forEach((row, y) => [...row].forEach((c, x) => (c === '.' || c === 'o') && expect(reach[y * COLS + x], `${x},${y}`).toBeGreaterThanOrEqual(0)))
    expect(reach[HOME.y * COLS + HOME.x]).toBe(-1)
    expect(EXIT_FIELD[HOME.y * COLS + HOME.x]).toBe(EXIT_FIELD[EXIT.y * COLS + EXIT.x] + 2)
  })
})

describe('muncher rules', () => {
  it('gets harder: faster ghosts, shorter scares, more chasing', () => {
    const [a, b] = [levelRules(1), levelRules(4)]
    expect(b.ghostSpeed).toBeGreaterThan(a.ghostSpeed)
    expect(b.fright).toBeLessThan(a.fright)
    expect(b.chase).toBeGreaterThan(a.chase)
    expect(levelRules(40).fright).toBeGreaterThan(0)
    expect(levelRules(40).ghostSpeed).toBeLessThan(7.2)
  })

  it('doubles the ghost bounty down a chain, up to 1600', () => {
    expect([0, 1, 2, 3, 4].map(ghostPoints)).toEqual([200, 400, 800, 1600, 1600])
  })

  it('wraps through the side tunnel instead of stopping', () => {
    const m = new Mover(0, 8)
    m.dx = -1
    m.advance(2.5, () => {})
    expect(m.cx).toBeGreaterThanOrEqual(COLS - 2)
    expect(m.x).toBeLessThan(COLS)
  })
})

describe('muncher play', () => {
  it('stands ready for two seconds, then eats dots for ten points each', () => {
    const { game, run, sfx } = start()
    run(1.8)
    expect(game.state).toBe('ready')
    expect(game.score).toBe(0)
    run(1.2)
    expect(game.state).toBe('play')
    expect(game.score).toBeGreaterThan(0)
    expect(game.score % 10).toBe(0)
    expect(sfx).toHaveBeenCalledWith('blip')
  })

  it('keeps a pressed turn for the next corner', () => {
    const { game, run } = start()
    run(4, 'up')
    expect(game.cell.x).toBe(7)
    expect(game.cell.y).toBeLessThan(START.y)
  })

  it('a power pellet scares every ghost and scores 50', () => {
    const dots = new Uint8Array(freshDots().length)
    dots[START.y * COLS + START.x - 1] = 2
    dots[1 * COLS + 1] = 1
    const { game, run } = start(dots)
    run(2.3)
    expect(game.score).toBe(50)
    expect(game.afraid).toBe(4)
  })

  it('clearing the last dot starts the next level', () => {
    const dots = new Uint8Array(freshDots().length)
    dots[START.y * COLS + START.x - 2] = 1
    const { game, run, sfx } = start(dots)
    run(2.6)
    expect(game.state).toBe('clear')
    expect(sfx).toHaveBeenCalledWith('chime')
    run(2)
    expect(game.stage).toBe(2)
    expect(game.state).toBe('ready')
  })

  it('loses a life per capture and ends after the third death animation', () => {
    const { game, run, sfx } = start()
    run(300)
    expect(game.over).toBe('lost')
    expect(game.spare).toBe(0)
    expect(sfx.mock.calls.filter(([name]) => name === 'buzz')).toHaveLength(3)
  })

  it('an idle player is caught, but not in the first half minute', () => {
    const { game, run } = start()
    run(25)
    expect(game.over).toBeNull()
    run(60)
    expect(game.over).toBe('lost')
  })
})

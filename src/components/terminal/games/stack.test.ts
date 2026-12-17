import { describe, expect, it, vi } from 'vitest'
import { seededRandom } from '../random'
import type { Button, Input } from './game'
import { Stack, landing, speedAt, stack } from './stack'

const start = () => {
  const sfx = vi.fn()
  const game = stack.create({ random: seededRandom(1), sfx }) as Stack
  const step = (...buttons: Button[]) => game.step({ held: new Set(), pressed: new Set(buttons), pointer: null } as Input)
  const wait = (seconds: number) => {
    for (let i = 0; i < seconds * 60 && !game.over; i++) step()
  }
  /** Presses the instant the slider is within a hair of dead centre */
  const perfect = (blocks: number) => {
    for (let i = 0; i < 60 * 200 && game.score < blocks; i++) step(...(Math.abs(game.aim.x - game.aim.topX) < 2.9 ? (['a'] as const) : []))
  }
  return { game, step, wait, perfect, sfx }
}

describe('landing', () => {
  const top = { x: 100, w: 100 }

  it('snaps a near-centre drop and keeps the width', () => {
    expect(landing(top, 102, 100)).toEqual({ x: 100, w: 100, perfect: true, cut: null })
  })

  it('slices off the overhang on either side', () => {
    expect(landing(top, 130, 100)).toEqual({ x: 130, w: 70, perfect: false, cut: { x: 200, w: 30 } })
    expect(landing(top, 60, 100)).toEqual({ x: 100, w: 60, perfect: false, cut: { x: 60, w: 40 } })
  })

  it('misses when nothing, or only a sliver, overlaps', () => {
    expect(landing(top, 220, 100)).toBeNull()
    expect(landing(top, 199, 100)).toBeNull()
  })
})

describe('stack', () => {
  it('scores a landed block and slices it', () => {
    const { game, step, sfx } = start()
    step('a')
    expect(game.score).toBe(1)
    expect(game.aim.topW).toBeGreaterThan(30)
    expect(game.aim.topW).toBeLessThan(40)
    expect(sfx).toHaveBeenCalledWith('click')
  })

  it('loses after a miss, once the fall has played out', () => {
    const { game, step, wait, sfx } = start()
    step('a')
    step('a')
    expect(game.over).toBeNull()
    expect(sfx).toHaveBeenCalledWith('buzz')
    wait(0.5)
    expect(game.over).toBeNull()
    wait(1)
    expect(game.over).toBe('lost')
    expect(game.score).toBe(1)
  })

  it('ignores presses while falling', () => {
    const { game, step } = start()
    step('a')
    step('a')
    step('a')
    expect(game.score).toBe(1)
  })

  it('chimes on perfects and widens the block after a streak, up to a cap', () => {
    const { game, perfect, sfx } = start()
    perfect(2)
    expect(game.aim.w).toBe(130)
    perfect(3)
    expect(game.aim.w).toBe(136)
    perfect(12)
    expect(game.aim.w).toBe(140)
    expect(sfx.mock.calls.filter(([n]) => n === 'chime')).toHaveLength(12)
  })

  it('breaks the streak with a sloppy drop, so the width stops growing', () => {
    const { game, perfect, step } = start()
    perfect(3)
    expect(game.aim.w).toBe(136)
    // Drop right away, far from centre: the block shrinks instead of growing
    step('a')
    expect(game.aim.w).toBeLessThan(130)
  })

  it('gets faster, but never past the cap', () => {
    expect(speedAt(10)).toBeGreaterThan(speedAt(0))
    expect(speedAt(500)).toBe(speedAt(1000))
  })

  it('lets go by itself when nobody presses anything, and the game ends', () => {
    const { game, wait } = start()
    wait(60)
    expect(game.score).toBeGreaterThan(0)
    expect(game.over).toBe('lost')
  })
})

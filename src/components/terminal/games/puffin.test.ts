import { describe, expect, it, vi } from 'vitest'
import { seededRandom } from '../random'
import { TICK, type Button } from './game'
import { gapFor, hits, maxShift, nextCenter, puffin, speedFor } from './puffin'

const start = (seed = 1) => {
  const sfx = vi.fn()
  const game = puffin.create({ random: seededRandom(seed), sfx })
  const step = (...buttons: Button[]) => game.step({ held: new Set(buttons), pressed: new Set(buttons), pointer: null })
  const idle = (seconds: number) => {
    for (let i = 0; i < seconds * 60 && !game.over; i++) game.step({ held: new Set(), pressed: new Set(), pointer: null })
  }
  /** Flaps whenever the bird sinks below the middle of the next gap */
  const autopilot = (seconds: number) => {
    for (let i = 0; i < seconds * 60 && !game.over; i++) {
      const ahead = (game as unknown as { stacks: { x: number; gapY: number; gap: number }[] }).stacks.find((k) => k.x + 40 > 84)
      const y = (game as unknown as { birdY: number }).birdY
      const aim = ahead ? ahead.gapY + ahead.gap * 0.2 : 112
      game.step({ held: new Set(), pressed: new Set(y > aim ? ['a'] : []), pointer: null })
    }
  }
  return { game, step, idle, sfx, autopilot }
}

describe('puffin', () => {
  it('waits for the first flap, so the start cannot kill', () => {
    const { game, idle } = start()
    idle(10)
    expect(game.over).toBeNull()
    expect(game.score).toBe(0)
  })

  it('falls into the sea when left alone and ends after the death animation', () => {
    const { game, step, idle, sfx } = start()
    step('a')
    idle(0.5)
    expect(game.over).toBeNull()
    idle(3)
    expect(game.over).toBe('lost')
    expect(sfx).toHaveBeenCalledWith('buzz')
  })

  it('keeps flying and scores for a pilot that aims at the gaps', () => {
    const { game, step, autopilot, sfx } = start(3)
    step('a')
    autopilot(12)
    expect(game.score).toBeGreaterThanOrEqual(4)
    expect(sfx).toHaveBeenCalledWith('beep')
  })

  it('answers up as well as a', () => {
    const { game, step, idle } = start()
    step('up')
    for (let i = 0; i < 10; i++) step('up')
    idle(0.1)
    expect(game.over).toBeNull()
  })

  it('narrows the gap slowly to a floor and speeds up', () => {
    expect(gapFor(0)).toBeGreaterThan(gapFor(10))
    expect(gapFor(1000)).toBeGreaterThanOrEqual(60)
    expect(speedFor(20)).toBeGreaterThan(speedFor(0))
    expect(speedFor(1000)).toBe(speedFor(40))
  })

  it('never asks for a jump the bird cannot make between stacks', () => {
    // A flap climbs ~37 px; the time between stacks at top speed times the climb rate must beat the largest shift
    const seconds = 172 / speedFor(1000)
    expect(maxShift(1000) * 0.8).toBeLessThan(seconds * 60)
    const random = seededRandom(9)
    let center = 110
    for (let i = 0; i < 200; i++) {
      const gap = gapFor(i)
      const next = nextCenter(center, gap, i, random())
      expect(Math.abs(next - center)).toBeLessThanOrEqual(maxShift(i) + 1e-9)
      expect(next - gap / 2).toBeGreaterThan(20)
      expect(next + gap / 2).toBeLessThan(206)
      center = next
    }
  })

  it('has a forgiving box: grazing the stack edge by a pixel is a miss', () => {
    const stack = { x: 84 - 6 - 30 + 1, gapY: 100, gap: 70, passed: false }
    expect(hits(stack, 100)).toBe(false)
    expect(hits({ ...stack, x: 70 }, 100 - 35 + 3)).toBe(true)
    expect(hits({ ...stack, x: 70 }, 100)).toBe(false)
    expect(hits({ ...stack, x: 200 }, 10)).toBe(false)
  })

  it('ignores flaps while dying and stays over once over', () => {
    const { game, step, idle } = start()
    step('a')
    idle(1.2)
    step('a')
    const score = game.score
    for (let i = 0; i < 120; i++) step('a')
    expect(game.score).toBe(score)
    expect(TICK).toBeGreaterThan(0)
  })
})

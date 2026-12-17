import { describe, expect, it, vi } from 'vitest'
import { seededRandom } from '../random'
import { TICK, type Input } from './game'
import { Lander, fuelFor } from './lander'
import { LIMITS, STEP, judgeLanding, makeTerrain, padWidth } from './landerParts'

const IDLE: Input = { held: new Set(), pressed: new Set(), pointer: null }
const SOFT = { vx: 3, vy: 12, angle: 0.05, feetOnPad: 2 }

const start = () => {
  const sfx = vi.fn()
  const game = new Lander({ random: seededRandom(3), sfx })
  const run = (seconds: number, input: Input = IDLE) => {
    for (let i = 0; i < seconds / TICK && !game.over; i++) game.step(input)
  }
  /** Hangs the craft just above the middle of the pad with the given sink speed and drift */
  const above = (pad = game.terrain.pads[0], vy = 12, vx = 0, shift = 0) => {
    Object.assign(game, { x: (pad.x0 + pad.x1) / 2 + shift, y: pad.y - 7.1, vx, vy, angle: 0 })
    return pad
  }
  return { game, run, above, sfx }
}

describe('lander', () => {
  it('judges a landing by speed, tilt, drift and pad, saying which', () => {
    expect(judgeLanding(SOFT)).toBeNull()
    expect(judgeLanding({ ...SOFT, vy: LIMITS.vy + 1 })).toMatch(/TOO FAST/)
    expect(judgeLanding({ ...SOFT, angle: -0.5 })).toMatch(/TILTED/)
    expect(judgeLanding({ ...SOFT, vx: -LIMITS.vx - 2 })).toMatch(/DRIFT/)
    expect(judgeLanding({ ...SOFT, feetOnPad: 0 })).toMatch(/MISSED/)
  })

  it('counts the verdict by the numbers the strip shows', () => {
    expect(judgeLanding({ ...SOFT, vy: LIMITS.vy + 0.4 })).toBeNull()
    expect(judgeLanding({ ...SOFT, vy: LIMITS.vy + 0.6 })).not.toBeNull()
  })

  it('makes flat pads that shrink with the level and stay apart', () => {
    expect(padWidth(3, 0)).toBeLessThan(padWidth(1, 0))
    expect(padWidth(1, 30)).toBeLessThan(padWidth(1, 0))
    expect(padWidth(3, 30)).toBeGreaterThanOrEqual(3 * STEP)
    for (let level = 0; level < 12; level++) {
      const { ys, pads } = makeTerrain(level, seededRandom(level + 1))
      expect(pads.length).toBe(level < 1 ? 2 : 3)
      pads.forEach((p, i) => {
        for (let x = p.x0; x <= p.x1; x += STEP) expect(ys[x / STEP]).toBe(p.y)
        if (i) expect(p.x0).toBeGreaterThan(pads[i - 1].x1)
      })
    }
  })

  it('falls for the first two seconds without harm', () => {
    const { game, run } = start()
    run(2)
    expect(game.phase).toBe('fly')
    expect(game.lives).toBe(3)
  })

  it('scores a soft landing by pad and fuel, then brings new ground', () => {
    const { game, run, above } = start()
    const old = game.terrain
    const pad = above(game.terrain.pads[1])
    run(1)
    expect(game.phase).toBe('landed')
    expect(game.score).toBe(pad.mult * 100 + Math.round(game.fuel))
    run(1.5)
    expect(game.level).toBe(1)
    expect(game.terrain).not.toBe(old)
    expect(game.fuel).toBe(fuelFor(1))
    expect(game.lives).toBe(3)
  })

  it('crashes when too fast, loses a craft and tries the same ground again', () => {
    const { game, run, above, sfx } = start()
    const terrain = game.terrain
    above(terrain.pads[0], 60)
    run(0.1)
    expect(game.phase).toBe('crash')
    expect(game.message).toMatch(/TOO FAST/)
    expect(game.lives).toBe(2)
    expect(sfx).toHaveBeenCalledWith('flare')
    run(2)
    expect(game.phase).toBe('fly')
    expect(game.terrain).toBe(terrain)
  })

  it('is lost only once the third crash has played out', () => {
    const { game, run, above } = start()
    for (let n = 0; n < 3; n++) {
      above(game.terrain.pads[0], 70)
      run(0.1)
      if (n < 2) run(2)
    }
    expect(game.lives).toBe(0)
    expect(game.over).toBeNull()
    run(2)
    expect(game.over).toBe('lost')
  })

  it('does not count a landing with one foot off the pad', () => {
    const { game, run, above } = start()
    const pad = game.terrain.pads[0]
    above(pad, 12, 0, (pad.x1 - pad.x0) / 2 + 2)
    run(1)
    expect(game.phase).toBe('crash')
    expect(game.message).toMatch(/PAD/)
    expect(game.score).toBe(0)
  })

  it('stops pushing once the fuel is gone', () => {
    const { game, run } = start()
    run(1)
    const burn: Input = { held: new Set(['up']), pressed: new Set(['up']), pointer: null }
    run(4, burn)
    expect(game.fuel).toBeGreaterThan(0)
    game.fuel = 0
    const before = game.vy
    run(0.5, burn)
    expect(game.vy).toBeGreaterThan(before)
  })
  it('ends a player who does nothing, well inside a minute', () => {
    const { game, run } = start()
    run(60)
    expect(game.over).toBe('lost')
    expect(game.score).toBe(0)
  })

  it('keeps the craft on the screen and still at the walls and the ceiling', () => {
    const { game, run } = start()
    Object.assign(game, { x: 20, y: 30, vx: -200, vy: -200 })
    run(0.2)
    expect(game.x).toBeGreaterThanOrEqual(8)
    expect(game.y).toBeGreaterThanOrEqual(22)
    expect(game.vx).toBe(0)
  })
})

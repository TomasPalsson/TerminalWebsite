import { describe, expect, it, vi } from 'vitest'
import { seededRandom } from '../random'
import { TICK, type Button } from './game'
import { WIN_SCORE, Herring, capFor, herring, jellyCount, kindAt, lineFor } from './herring'
import { SURF } from './herringParts'

const start = (seed = 1) => {
  const sfx = vi.fn()
  const game = herring.create({ random: seededRandom(seed), sfx }) as Herring
  const step = (...buttons: Button[]) => game.step({ held: new Set(buttons), pressed: new Set(buttons), pointer: null })
  const idle = (seconds: number) => {
    for (let i = 0; i < Math.round(seconds / TICK) && !game.over; i++) game.step({ held: new Set(), pressed: new Set(), pointer: null })
  }
  /** Takes the sea clear of fish and jellyfish, so a test controls what the hook meets */
  const empty = () => {
    game.fish.forEach((f) => Object.assign(f, { live: false, wait: 99 }))
    game.jellyN = 0
  }
  const fishAtHook = (kind: number) => Object.assign(game.fish[0], { live: true, kind, x: game.x, y: SURF + game.depth, vx: 0, base: SURF + game.depth })
  return { game, step, idle, sfx, empty, fishAtHook }
}

describe('herring', () => {
  it('gives a safe start: the clock waits for the first drop, which comes by itself', () => {
    const { game, idle } = start()
    idle(2)
    expect(game.phase).toBe('ready')
    expect(game.left).toBe(90)
    idle(1)
    expect(game.phase).toBe('sink')
  })

  it('lets a player who does nothing stall after the first cast, and the clock ends it as lost', () => {
    const { game, idle, empty } = start()
    empty()
    idle(8)
    expect(game.casts).toBe(1)
    expect(game.phase).toBe('ready')
    idle(100)
    expect(game.casts).toBe(1)
    expect(game.over).toBe('lost')
  })

  it('catches fish only on the way up, and scores them when the hook is home', () => {
    const { game, step, idle, empty, fishAtHook } = start()
    empty()
    step('a')
    idle(1)
    const sinking = fishAtHook(1)
    idle(0.05)
    expect(game.loaded).toBe(0)
    expect(sinking.live).toBe(true)
    step('up')
    expect(game.phase).toBe('reel')
    fishAtHook(1)
    idle(0.05)
    expect(game.loaded).toBe(1)
    expect(game.score).toBe(0)
    idle(3)
    expect(game.score).toBe(3)
    expect(game.loaded).toBe(0)
  })

  it('sinks to the end of the line, then turns by itself', () => {
    const { game, step, idle, empty } = start()
    empty()
    step('a')
    idle(lineFor(0) / 56 + 0.2)
    expect(game.phase).toBe('reel')
    expect(game.depth).toBeLessThanOrEqual(lineFor(0))
  })

  it('stops taking fish when the line is full', () => {
    const { game, step, idle, empty, fishAtHook, sfx } = start()
    empty()
    step('a')
    idle(0.5)
    step('up')
    for (let i = 0; i < capFor(0) + 1; i++) {
      fishAtHook(0)
      idle(0.02)
    }
    expect(game.loaded).toBe(capFor(0))
    expect(sfx).toHaveBeenCalledWith('blop')
  })

  it('a sting while sinking pulls the hook up; a sting while reeling drops the catch, and only stings once a second', () => {
    const { game, step, idle, empty, fishAtHook, sfx } = start()
    empty()
    step('a')
    idle(1)
    game.jellyN = 1
    Object.assign(game.jellies[0], { x: game.x, y: SURF + game.depth - 2, vx: 0, base: SURF + game.depth - 2, phase: 0 })
    idle(0.02)
    expect(game.phase).toBe('reel')
    expect(sfx.mock.calls.filter(([n]) => n === 'buzz')).toHaveLength(1)
    idle(1.1)
    fishAtHook(1)
    idle(0.02)
    expect(game.loaded).toBe(1)
    Object.assign(game.jellies[0], { x: game.x, y: SURF + game.depth - 2, vx: 0, base: SURF + game.depth - 2 })
    idle(0.02)
    expect(game.loaded).toBe(0)
    idle(3)
    expect(game.score).toBe(0)
  })

  it('lengthens the line and the catch with the score, up to a limit', () => {
    expect(lineFor(10)).toBeGreaterThan(lineFor(0))
    expect(capFor(10)).toBeGreaterThan(capFor(0))
    expect(lineFor(9999)).toBeLessThanOrEqual(184)
    expect(capFor(9999)).toBeLessThanOrEqual(10)
    expect(jellyCount(80, 8)).toBeGreaterThan(jellyCount(0, 0))
  })

  it('keeps gold for the deep and herring for the shallows', () => {
    expect(kindAt(0.1, 0.001)).toBe(0)
    expect(kindAt(0.95, 0.01)).toBe(2)
    expect(kindAt(0.95, 0.99)).toBe(0)
    expect(kindAt(0.6, 0.2)).toBe(1)
  })

  it('ends after 90 seconds, banking what is on the line, and judges the haul', () => {
    const { game, step, idle, empty, fishAtHook } = start()
    empty()
    step('a')
    idle(0.5)
    step('up')
    fishAtHook(2)
    idle(0.02)
    expect(game.loaded).toBe(1)
    game.left = 0.05
    idle(0.2)
    expect(game.score).toBe(10)
    expect(game.over).toBeNull()
    idle(2)
    expect(10).toBeLessThan(WIN_SCORE)
    expect(game.over).toBe('lost')
  })
})

import { describe, expect, it, vi } from 'vitest'
import { Echo, LIVES, WIN_LENGTH } from './echo'
import { padAt, period } from './echoParts'
import { PADS } from './echoParts'
import type { Button, Input } from './game'

/** random() gives these pads in turn: 0 up, 1 right, 2 down, 3 left */
function start(pads: number[] = [0, 3, 1, 2, 2, 0, 1, 3, 0, 0, 1, 1, 2, 3, 0, 1]) {
  const sfx = vi.fn()
  let n = 0
  const game = new Echo({ random: () => (pads[n++ % pads.length] + 0.5) / 4, sfx })
  const press = (...buttons: Button[]): Input => ({ held: new Set(), pressed: new Set(buttons), pointer: null })
  const idle = (seconds: number) => {
    for (let i = 0; i < seconds * 60 && !game.over; i++) game.step(press())
  }
  const toInput = () => {
    for (let i = 0; i < 60 * 20 && game.phase !== 'input'; i++) game.step(press())
  }
  const tap = (pad: number) => game.step(press(PADS[pad].key))
  return { game, sfx, idle, toInput, tap, press }
}

describe('echo', () => {
  it('starts with one light, then waits for the player', () => {
    const { game, toInput } = start()
    expect(game.seq).toEqual([0])
    expect(game.phase).toBe('intro')
    toInput()
    expect(game.phase).toBe('input')
  })

  it('scores every right press and grows the sequence by one', () => {
    const { game, toInput, tap, idle } = start()
    toInput()
    tap(0)
    expect(game.score).toBe(1)
    idle(1)
    expect(game.seq).toEqual([0, 3])
    toInput()
    tap(0)
    tap(3)
    expect(game.score).toBe(3)
  })

  it('ignores presses while the lights are playing', () => {
    const { game, idle, tap } = start()
    idle(1.1)
    expect(game.phase).toBe('show')
    tap(2)
    expect(game.lives).toBe(LIVES)
    expect(game.score).toBe(0)
  })

  it('costs a life for a wrong pad and replays the same sequence', () => {
    const { game, toInput, tap, idle } = start()
    toInput()
    tap(2)
    expect(game.lives).toBe(LIVES - 1)
    expect(game.phase).toBe('miss')
    idle(2)
    expect(game.seq).toEqual([0])
    toInput()
    expect(game.at).toBe(0)
  })

  it('loses only after the last slip has had its moment', () => {
    const { game, toInput, tap, idle } = start()
    for (let life = 0; life < LIVES; life++) {
      toInput()
      tap(2)
      if (life < LIVES - 1) idle(2)
    }
    expect(game.over).toBeNull()
    idle(2)
    expect(game.over).toBe('lost')
  })

  it('counts two arrows in one instant as one try', () => {
    const { game, toInput, press } = start()
    toInput()
    game.step(press('down', 'left'))
    expect(game.lives).toBe(LIVES - 1)
  })

  it('takes a click on a pad, and ignores a click on the hub or a bare a', () => {
    const { game, toInput, press } = start()
    toInput()
    game.step({ held: new Set(), pressed: new Set<Button>(['a']), pointer: { x: 160, y: 134, down: true } })
    game.step(press('a'))
    expect(game.score).toBe(0)
    expect(game.lives).toBe(LIVES)
    game.step({ held: new Set(), pressed: new Set<Button>(['a']), pointer: { x: 160, y: 70, down: true } })
    expect(game.score).toBe(1)
    expect(padAt(240, 140)).toBe(1)
  })

  it('wins after repeating the longest sequence, and speeds up on the way', () => {
    const { game, idle, tap } = start()
    for (let guard = 0; guard < 30000 && !game.over; guard++) {
      if (game.phase === 'input') tap(game.seq[game.at])
      else idle(1 / 60)
    }
    expect(game.over).toBe('won')
    expect(game.seq.length).toBe(WIN_LENGTH)
    expect(game.score).toBe((WIN_LENGTH * (WIN_LENGTH + 1)) / 2)
    expect(period(WIN_LENGTH)).toBeLessThan(period(1))
    expect(period(99)).toBeGreaterThan(0.2)
  })

  it('loses a life when the player walks away, and ends if they never come back', () => {
    const { game, idle } = start()
    idle(60)
    expect(game.over).toBe('lost')
    expect(game.score).toBe(0)
  })

  it('does not pay twice for presses repeated after a slip', () => {
    const { game, toInput, tap, idle } = start()
    toInput()
    tap(0)
    idle(1)
    toInput()
    tap(0)
    tap(2)
    expect(game.score).toBe(2)
    idle(2)
    toInput()
    tap(0)
    tap(3)
    expect(game.score).toBe(3)
    tap(0)
    expect(game.score).toBe(3)
  })

  it('gives a life back every fifth round', () => {
    const { game, toInput, tap, idle } = start()
    toInput()
    tap(2)
    idle(2)
    expect(game.lives).toBe(LIVES - 1)
    for (let guard = 0; guard < 6000 && game.seq.length < 6; guard++) {
      if (game.phase === 'input') tap(game.seq[game.at])
      else idle(1 / 60)
    }
    expect(game.lives).toBe(LIVES)
  })
})

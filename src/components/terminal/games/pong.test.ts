import { describe, expect, it } from 'vitest'
import { seededRandom } from '../random'
import { FIELD, PongMatch, WIN_SCORE } from './pong'

describe('PongMatch', () => {
  it('keeps the ball and paddles on the field for ten minutes of play, and points get scored', () => {
    const game = new PongMatch(seededRandom(3))
    let points = 0
    for (let i = 0; i < 24 * 600; i++) {
      const before = game.score[0] + game.score[1]
      game.step(1 / 24)
      if (game.score[0] + game.score[1] !== before) points += 1
      expect(game.ball.x).toBeGreaterThanOrEqual(0)
      expect(game.ball.x).toBeLessThanOrEqual(FIELD.w)
      expect(game.ball.y).toBeGreaterThanOrEqual(0)
      expect(game.ball.y).toBeLessThanOrEqual(FIELD.h)
      game.paddles.forEach((y) => expect(y).toBeGreaterThan(0))
    }
    expect(points).toBeGreaterThan(3)
  })

  it('leaves the visitor\'s paddle alone until it is moved', () => {
    const game = new PongMatch(seededRandom(3))
    const pad = { move: 0, goal: null as number | null }
    game.take(pad)
    for (let i = 0; i < 120; i++) game.step(1 / 60)
    expect(game.paddles[0]).toBe(FIELD.h / 2)
    pad.move = -1
    for (let i = 0; i < 12; i++) game.step(1 / 60)
    expect(game.paddles[0]).toBeLessThan(FIELD.h / 2)
    pad.move = 0
    pad.goal = 90
    for (let i = 0; i < 60; i++) game.step(1 / 60)
    expect(game.paddles[0]).toBe(90)
  })

  /** Plays one game, with the visitor\'s paddle following `aim` */
  const playOut = (seed: number, aim: (game: PongMatch) => number) => {
    const events: string[] = []
    const game = new PongMatch(seededRandom(seed), (e) => events.push(e))
    const pad = { move: 0, goal: null as number | null }
    game.take(pad)
    for (let i = 0; i < 60 * 1200 && !game.over; i++) {
      pad.goal = aim(game)
      game.step(1 / 60)
    }
    return { game, events }
  }

  it('can be won by someone who hits the ball, and lost by someone who does not', () => {
    const seeds = [1, 2, 3, 4, 5]
    seeds.forEach((seed) => {
      const won = playOut(seed, (g) => g.ball.y + 7)
      expect(won.events[won.events.length - 1]).toBe('won')
      expect(won.game.score[0]).toBe(WIN_SCORE)
      expect(playOut(seed, () => 10).events.pop()).toBe('lost')
    })
  })

  it('never passes through a paddle, even at 10 frames a second', () => {
    const { game } = playOut(1, (g) => g.ball.y)
    game.take({ move: 0, goal: null })
    game.ball = { x: 30, y: FIELD.h / 2, vx: -170, vy: 0 }
    for (let i = 0; i < 12; i++) game.step(1 / 10)
    expect(game.score[1]).toBe(0)
  })
})

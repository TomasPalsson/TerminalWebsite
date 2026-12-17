import { describe, expect, it, vi } from 'vitest'
import { seededRandom } from '../random'
import { Bricks, steer } from './bricks'
import { BRICK, COLS, LAYOUTS, PADDLE } from './bricksParts'
import type { Button, Input } from './game'

const start = (seed = 1) => {
  const sfx = vi.fn()
  const game = new Bricks({ random: seededRandom(seed), sfx })
  const tick = (...pressed: Button[]) => {
    const held = new Set<Button>(pressed)
    game.step({ held, pressed: new Set(pressed), pointer: null } satisfies Input)
  }
  const run = (seconds: number) => {
    for (let i = 0; i < seconds * 60 && !game.over; i++) tick()
  }
  return { game, tick, run, sfx }
}

/** Puts a flying ball at a place, as if it had been playing a while */
const fling = (game: Bricks, x: number, y: number, vx: number, vy: number) => {
  game.phase = 'play'
  game.balls[0].place(x, y, vx, vy)
}

/** A paddle that follows the ball, to play whole levels */
const autopilot = (game: Bricks): Input => {
  const ball = game.balls.filter((b) => b.alive).sort((a, b) => b.y - a.y)[0]
  const held = new Set<Button>()
  if (ball && ball.x > game.paddleX + 4) held.add('right')
  if (ball && ball.x < game.paddleX - 4) held.add('left')
  return { held, pressed: new Set<Button>(game.phase === 'serve' ? ['a'] : []), pointer: null }
}

describe('bricks', () => {
  it('keeps the ball off the horizontal', () => {
    const skim = { vx: 200, vy: 1 }
    steer(skim, 150)
    expect(Math.abs(skim.vy) / 150).toBeGreaterThanOrEqual(0.29)
    expect(Math.hypot(skim.vx, skim.vy)).toBeCloseTo(150)
    const still = { vx: 0, vy: 0 }
    steer(still, 150)
    expect(still.vy).toBeLessThan(0)
  })

  it('waits on the paddle until a launches it', () => {
    const { game, tick, run } = start()
    run(1)
    expect(game.phase).toBe('serve')
    tick('a')
    expect(game.phase).toBe('play')
    expect(game.balls[0].vy).toBeLessThan(0)
  })

  it('sends the ball left or right by where it meets the paddle', () => {
    const { game, tick } = start()
    const leave = (offset: number) => {
      fling(game, game.paddleX + offset, PADDLE.y - 2, 0, 100)
      tick()
      return game.balls[0].vx
    }
    expect(leave(-20)).toBeLessThan(-60)
    expect(leave(20)).toBeGreaterThan(60)
    expect(Math.abs(leave(0))).toBeLessThan(40)
    expect(game.balls[0].vy).toBeLessThan(0)
  })

  it('breaks a weak brick at once and a tough one in two hits, scoring each', () => {
    const { game, tick } = start()
    const x = (col: number) => BRICK.x + col * BRICK.w + 15
    const drop = (col: number) => {
      fling(game, x(col), BRICK.y + 3, 0, 150)
      for (let i = 0; i < 16; i++) tick()
    }
    drop(0)
    expect(game.hp[COLS]).toBe(0)
    expect(game.score).toBe(10)
    // Clear the way down column 4 to row 3, which takes two hits
    game.hp[COLS + 4] = 0
    game.hp[2 * COLS + 4] = 0
    drop(4)
    expect(game.hp[3 * COLS + 4]).toBe(1)
    expect(game.score).toBe(15)
    drop(4)
    expect(game.hp[3 * COLS + 4]).toBe(0)
    expect(game.score).toBe(35)
  })

  it('costs a life when the last ball falls, and ends only after the death animation', () => {
    const { game, tick, run } = start()
    for (let life = 0; life < 2; life++) {
      fling(game, 10, 230, 0, 200)
      run(0.3)
      expect(game.lives).toBe(2 - life)
      run(1)
      expect(game.phase).toBe('serve')
    }
    fling(game, 10, 230, 0, 200)
    run(0.3)
    expect(game.lives).toBe(0)
    expect(game.over).toBeNull()
    tick()
    run(2)
    expect(game.over).toBe('lost')
  })

  it('catches power-ups: wide paddle, three balls, slow motion', () => {
    const { game, run } = start()
    const drop = (kind: number) => {
      game.phase = 'play'
      game.balls[0].place(40, 100, 0, -100)
      const capsule = game['capsules'][0]
      Object.assign(capsule, { alive: true, x: game.paddleX, y: PADDLE.y - 4, kind })
      run(0.05)
    }
    drop(0)
    run(1)
    expect(game.paddleW).toBeGreaterThan(PADDLE.w + 20)
    const before = game.speed
    drop(2)
    expect(game.speed).toBeLessThan(before)
    drop(1)
    expect(game.balls.filter((b) => b.alive)).toHaveLength(3)
  })

  it('moves to the next wall when the last brick goes, and wins after the last wall', () => {
    const { game, tick, run } = start()
    for (let level = 0; level < LAYOUTS.length; level++) {
      expect(game.level).toBe(level)
      game.hp.fill(0)
      game.hp[2] = 1
      game.remaining = 1
      fling(game, BRICK.x + 2 * BRICK.w + 15, BRICK.y + BRICK.h + 2, 0, -150)
      for (let i = 0; i < 6; i++) tick()
      expect(game.phase).toBe('clear')
      run(1.5)
    }
    expect(game.over).toBe('won')
  })

  it('never leaves a ball skimming sideways, and a simple player clears the first wall', () => {
    const { game } = start(3)
    let worst = 1
    for (let i = 0; i < 60 * 150 && game.level === 0 && !game.over; i++) {
      game.step(autopilot(game))
      for (const b of game.balls) if (b.alive && game.phase === 'play') worst = Math.min(worst, Math.abs(b.vy) / Math.hypot(b.vx, b.vy))
    }
    expect(worst).toBeGreaterThanOrEqual(0.29)
    expect(game.level).toBeGreaterThan(0)
  })
})

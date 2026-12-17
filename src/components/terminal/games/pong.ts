import { INK, rect } from './draw'
import { FIELD as PICTURE, TICK, type GameDef, type Input } from './game'

/** The court is worked out at half the picture's size */
const ZOOM = 2
export const FIELD = { w: PICTURE.w / ZOOM, h: PICTURE.h / ZOOM } as const
const PADDLE = { w: 3, h: 20, inset: 9 } as const
const BALL = 3
const SERVE_SPEED = 62
const MAX_SPEED = 170
/** The television's own players: good but not perfect */
const PADDLE_SPEED = 36
/** A visitor's paddle keeps up with a hand */
const PLAYER_SPEED = 150
export const WIN_SCORE = 7
/** A breath before each serve, in seconds */
const PAUSE = 0.7

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v))

/** What the visitor at the left paddle wants: a direction from keys, or a height from the mouse */
export type Pad = { move: number; goal: number | null }
export type PongEvent = 'hit' | 'wall' | 'score' | 'miss' | 'won' | 'lost'

/** Pong. Plays itself until someone takes the left paddle. */
export class PongMatch {
  ball = { x: FIELD.w / 2, y: FIELD.h / 2, vx: SERVE_SPEED, vy: 26 }
  paddles = [FIELD.h / 2, FIELD.h / 2]
  score = [0, 0]
  over = false
  private pad: Pad | null = null
  private wait = 0

  constructor(private random: () => number, private onEvent: (event: PongEvent) => void = () => {}) {}

  /** Hands the left paddle to a visitor, or back to the television with null; either way a new game */
  take(pad: Pad | null) {
    this.pad = pad
    this.score = [0, 0]
    this.over = false
    this.serve(1)
  }

  private serve(direction: number) {
    this.ball = { x: FIELD.w / 2, y: FIELD.h / 2, vx: SERVE_SPEED * direction, vy: (this.random() - 0.5) * 80 }
    this.wait = this.pad ? PAUSE : 0
    if (!this.pad && Math.max(...this.score) > 9) this.score = [0, 0]
  }

  private follow(side: number, goal: number, reach: number) {
    const y = this.paddles[side]
    this.paddles[side] = clamp(y + clamp(goal - y, -reach, reach), PADDLE.h / 2, FIELD.h - PADDLE.h / 2)
  }

  /** The television's paddles follow the ball once it is coming their way, at a limited speed */
  private movePaddles(dt: number) {
    ;[0, 1].forEach((side) => {
      if (side === 0 && this.pad) {
        const { move, goal } = this.pad
        this.follow(0, move ? this.paddles[0] + move * FIELD.h : goal ?? this.paddles[0], (move ? PLAYER_SPEED * 0.75 : PLAYER_SPEED * 2) * dt)
        return
      }
      const coming = side === 0 ? this.ball.vx < 0 : this.ball.vx > 0
      // Plays up when it is losing, so a game stays a game
      const effort = this.pad ? PADDLE_SPEED * (1.05 + 0.05 * (this.score[0] - this.score[1])) : PADDLE_SPEED
      this.follow(side, coming ? this.ball.y : FIELD.h / 2, effort * dt)
    })
  }

  private bounce(side: 0 | 1) {
    const offset = (this.ball.y - this.paddles[side]) / (PADDLE.h / 2)
    const speed = Math.min(MAX_SPEED, Math.abs(this.ball.vx) * 1.06)
    this.ball.vx = side === 0 ? speed : -speed
    this.ball.x = side === 0 ? PADDLE.inset + PADDLE.w : FIELD.w - PADDLE.inset - PADDLE.w
    this.ball.vy = offset * 62 + (this.random() - 0.5) * 18
    this.onEvent('hit')
  }

  private point(loser: 0 | 1) {
    const winner = 1 - loser
    this.score[winner] += 1
    if (this.pad && this.score[winner] >= WIN_SCORE) {
      this.over = true
      this.onEvent(winner === 0 ? 'won' : 'lost')
      return
    }
    this.onEvent(winner === 0 ? 'score' : 'miss')
    this.serve(loser === 0 ? -1 : 1)
  }

  step(dt: number) {
    if (this.over) return
    this.movePaddles(dt)
    if (this.wait > 0) {
      this.wait -= dt
      return
    }
    const { ball } = this
    const before = ball.x
    ball.x += ball.vx * dt
    ball.y += ball.vy * dt
    if (ball.y < BALL || ball.y > FIELD.h - BALL) {
      ball.y = clamp(ball.y, BALL, FIELD.h - BALL)
      ball.vy = -ball.vy
      this.onEvent('wall')
    }
    const side = ball.vx < 0 ? 0 : 1
    const face = side === 0 ? PADDLE.inset + PADDLE.w : FIELD.w - PADDLE.inset - PADDLE.w
    // Crossing the paddle's face this step: one already past it is lost
    const reached = side === 0 ? before >= face && ball.x < face : before <= face && ball.x > face
    if (reached && Math.abs(ball.y - this.paddles[side]) < PADDLE.h / 2 + BALL) this.bounce(side)
    else if (ball.x < 0 || ball.x > FIELD.w) this.point(side)
  }

  draw(ctx: CanvasRenderingContext2D) {
    // Not quite clearing leaves the phosphor trail
    ctx.fillStyle = 'rgba(16, 34, 46, 0.55)'
    ctx.fillRect(0, 0, FIELD.w, FIELD.h)
    ctx.fillStyle = '#4a6b78'
    for (let y = 3; y < FIELD.h; y += 8) ctx.fillRect(FIELD.w / 2 - 0.5, y, 1, 4)
    ctx.font = '700 18px "JetBrains Mono", monospace'
    ctx.textAlign = 'center'
    ctx.textBaseline = 'alphabetic'
    ctx.fillText(String(this.score[0]), FIELD.w * 0.36, 20)
    ctx.fillText(String(this.score[1]), FIELD.w * 0.64, 20)
    ctx.fillStyle = this.pad ? '#7dffab' : '#d8f6ff'
    ctx.fillRect(PADDLE.inset, this.paddles[0] - PADDLE.h / 2, PADDLE.w, PADDLE.h)
    ctx.fillStyle = '#d8f6ff'
    ctx.fillRect(FIELD.w - PADDLE.inset - PADDLE.w, this.paddles[1] - PADDLE.h / 2, PADDLE.w, PADDLE.h)
    if (!this.over) ctx.fillRect(this.ball.x - BALL / 2, this.ball.y - BALL / 2, BALL, BALL)
  }
}

/** Turns the console's buttons and pointer into a paddle */
function steer(pad: Pad, { held, pointer }: Input) {
  pad.move = Number(held.has('down')) - Number(held.has('up'))
  pad.goal = pointer ? pointer.y / ZOOM : null
}

const SOUNDS = { hit: 'blip', wall: 'blop', score: 'beep', miss: 'buzz', won: 'chime', lost: 'buzz' } as const

export const pong: GameDef = {
  id: 'pong',
  title: 'Pong',
  hint: 'up / down or mouse · first to 7',
  icon: (ctx) => {
    rect(ctx, 5, 6, 4, 14, INK.green)
    rect(ctx, 39, 16, 4, 14, INK.white)
    rect(ctx, 24, 14, 4, 4, INK.white)
  },
  create: ({ random, sfx }) => {
    const match = new PongMatch(random, (event) => sfx(SOUNDS[event]))
    const pad: Pad = { move: 0, goal: null }
    match.take(pad)
    return {
      step: (input) => {
        steer(pad, input)
        match.step(TICK)
      },
      draw: (ctx) => {
        ctx.save()
        ctx.scale(ZOOM, ZOOM)
        match.draw(ctx)
        ctx.restore()
      },
      get score() {
        return match.score[0]
      },
      get over() {
        return match.over ? (match.score[0] > match.score[1] ? 'won' : 'lost') : null
      },
    }
  },
}

import { INK, disc, rect, text } from './draw'
import { FIELD } from './game'

export const TOP = 14
export const COLS = 10
export const ROWS = 8
export const BRICK = { w: 30, h: 10, x: 10, y: 32 } as const
export const PADDLE = { y: 220, h: 6, w: 44, wide: 74 } as const
export const BALL_R = 3
export const MAX_BALLS = 6

/** Wall layouts, one digit per brick: its toughness (hits to break). Finishing the last one wins. */
export const LAYOUTS: readonly (readonly string[])[] = [
  ['..........', '1111111111', '1111111111', '2222222222', '1111111111'],
  ['....11....', '...1221...', '..122221..', '.12222221.', '1111111111'],
  ['2121212121', '.1.1.1.1.1', '3333333333', '1.1.1.1.1.', '1212121212'],
  ['33.1111.33', '3..2222..3', '3.222222.3', '3..2222..3', '33.1111.33'],
  ['3333333333', '2222222222', '3.3.33.3.3', '2222222222', '1111111111', '1.1.11.1.1'],
]

export const POWERS = [
  { letter: 'W', color: INK.blue, label: 'wide' },
  { letter: 'M', color: INK.green, label: 'multi' },
  { letter: 'S', color: INK.orange, label: 'slow' },
] as const

const ROW_TINTS = [INK.blue, INK.green, INK.purple, INK.pink]
const sign = (v: number, fallback = 1) => (v < 0 ? -1 : v > 0 ? 1 : fallback)

/** Colour follows what is left of a brick, so damage is visible */
export function brickColor(hp: number, row: number): string {
  if (hp >= 3) return INK.red
  if (hp === 2) return INK.yellow
  return ROW_TINTS[row % ROW_TINTS.length]
}

export class Ball {
  alive = false
  x = 0
  y = 0
  vx = 0
  vy = 0
  trail = new Float32Array(8)

  place(x: number, y: number, vx = 0, vy = 0) {
    this.alive = true
    this.x = x
    this.y = y
    this.vx = vx
    this.vy = vy
    for (let i = 0; i < 4; i++) {
      this.trail[i * 2] = x
      this.trail[i * 2 + 1] = y
    }
  }

  remember() {
    this.trail.copyWithin(2, 0, 6)
    this.trail[0] = this.x
    this.trail[1] = this.y
  }
}

const MIN_VERT = 0.3
const MIN_SIDE = 0.18

/** Rescales a velocity to `speed` and keeps it off the horizontal (a ball that skims along forever) and the dead vertical */
export function steer(v: { vx: number; vy: number }, speed: number) {
  const len = Math.hypot(v.vx, v.vy)
  let ux = len > 1e-6 ? v.vx / len : 0
  let uy = len > 1e-6 ? v.vy / len : -1
  if (Math.abs(uy) < MIN_VERT) {
    uy = sign(uy, -1) * MIN_VERT
    ux = sign(ux) * Math.sqrt(1 - uy * uy)
  }
  if (Math.abs(ux) < MIN_SIDE) {
    ux = sign(ux) * MIN_SIDE
    uy = sign(uy, -1) * Math.sqrt(1 - ux * ux)
  }
  v.vx = ux * speed
  v.vy = uy * speed
}

/** Where on the paddle the ball met it decides the way out: the edges send it about 62 degrees off vertical */
export function paddleBounce(v: { vx: number; vy: number }, offset: number, speed: number) {
  const angle = Math.max(-1, Math.min(1, offset)) * 1.08
  v.vx = Math.sin(angle) * speed
  v.vy = -Math.cos(angle) * speed
}

/** A fixed pool of sparks, so bursts cost nothing to make */
export class Sparks {
  private readonly n = 140
  private x = new Float32Array(this.n)
  private y = new Float32Array(this.n)
  private vx = new Float32Array(this.n)
  private vy = new Float32Array(this.n)
  private life = new Float32Array(this.n)
  private span = new Float32Array(this.n)
  private color: string[] = new Array(this.n).fill(INK.white)
  private next = 0

  emit(x: number, y: number, count: number, color: string, speed: number, random: () => number) {
    for (let k = 0; k < count; k++) {
      const i = this.next
      this.next = (this.next + 1) % this.n
      const a = random() * Math.PI * 2
      const s = speed * (0.3 + random() * 0.7)
      this.x[i] = x
      this.y[i] = y
      this.vx[i] = Math.cos(a) * s
      this.vy[i] = Math.sin(a) * s - speed * 0.2
      this.span[i] = this.life[i] = 0.3 + random() * 0.35
      this.color[i] = color
    }
  }

  update(dt: number) {
    for (let i = 0; i < this.n; i++) {
      if (this.life[i] <= 0) continue
      this.life[i] -= dt
      this.x[i] += this.vx[i] * dt
      this.y[i] += this.vy[i] * dt
      this.vy[i] += 220 * dt
    }
  }

  draw(ctx: CanvasRenderingContext2D) {
    for (let i = 0; i < this.n; i++) {
      if (this.life[i] <= 0) continue
      ctx.globalAlpha = Math.min(1, (this.life[i] / this.span[i]) * 1.4)
      rect(ctx, this.x[i] - 1, this.y[i] - 1, 2, 2, this.color[i])
    }
    ctx.globalAlpha = 1
  }
}

export function drawBrick(ctx: CanvasRenderingContext2D, i: number, hp: number, flash: number) {
  const col = i % COLS
  const row = Math.floor(i / COLS)
  const x = BRICK.x + col * BRICK.w
  const y = BRICK.y + row * BRICK.h
  const color = flash > 0 ? INK.white : brickColor(hp, row)
  rect(ctx, x + 1, y + 1, BRICK.w - 2, BRICK.h - 2, color)
  rect(ctx, x + 1, y + 1, BRICK.w - 2, 2, 'rgba(255,255,255,0.35)')
  rect(ctx, x + 1, y + BRICK.h - 3, BRICK.w - 2, 2, 'rgba(0,0,0,0.3)')
  if (hp >= 2 && flash <= 0) rect(ctx, x + 6, y + 4, BRICK.w - 12, 2, 'rgba(0,0,0,0.3)')
}

export function drawPaddle(ctx: CanvasRenderingContext2D, x: number, width: number, squash: number) {
  const h = PADDLE.h + squash * 2
  const w = width - squash * 5
  const y = PADDLE.y - squash * 2
  rect(ctx, x - w / 2, y, w, h, INK.white)
  rect(ctx, x - w / 2, y + h - 2, w, 2, INK.grey)
  rect(ctx, x - w / 2, y, 3, h, INK.blue)
  rect(ctx, x + w / 2 - 3, y, 3, h, INK.blue)
}

export function drawBall(ctx: CanvasRenderingContext2D, ball: Ball) {
  for (let i = 3; i >= 1; i--) {
    ctx.globalAlpha = 0.5 - i * 0.12
    disc(ctx, ball.trail[i * 2], ball.trail[i * 2 + 1], BALL_R - 0.5, INK.white)
  }
  ctx.globalAlpha = 1
  disc(ctx, ball.x, ball.y, BALL_R, INK.white)
}

export function drawCapsule(ctx: CanvasRenderingContext2D, x: number, y: number, kind: number, t: number) {
  const power = POWERS[kind]
  rect(ctx, x - 9, y - 5, 18, 10, power.color)
  rect(ctx, x - 9, y - 5, 18, 2, 'rgba(255,255,255,0.4)')
  if (Math.floor(t * 8) % 2) rect(ctx, x - 9, y - 5, 18, 10, 'rgba(255,255,255,0.18)')
  text(ctx, power.letter, x, y + 0.5, INK.black, 9)
}

/** Score, level, running power-ups and lives in a strip above the play */
export function drawHud(ctx: CanvasRenderingContext2D, score: number, level: number, lives: number, timers: readonly number[]) {
  rect(ctx, 0, 0, FIELD.w, TOP, INK.black)
  rect(ctx, 0, TOP - 1, FIELD.w, 1, INK.slate)
  text(ctx, String(score).padStart(5, '0'), 6, 7, INK.white, 10, 'left')
  text(ctx, `LV ${level + 1}`, 118, 7, INK.grey, 10, 'left')
  timers.forEach((left, kind) => {
    if (left > 0) {
      rect(ctx, 165 + kind * 30, 4, 4, 6, POWERS[kind].color)
      rect(ctx, 171 + kind * 30, 5, Math.min(20, left * 2), 4, POWERS[kind].color)
    }
  })
  for (let i = 0; i < lives; i++) rect(ctx, FIELD.w - 14 - i * 16, 4, 12, 5, INK.white)
}

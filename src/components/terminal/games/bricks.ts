import { INK, clamp, clear, disc, line, rect, text } from './draw'
import { FIELD, TICK, type Game, type GameDef, type GameEnv, type Input } from './game'
import {
  BALL_R, BRICK, COLS, LAYOUTS, MAX_BALLS, PADDLE, POWERS, ROWS, TOP, Ball, Sparks,
  brickColor, drawBall, drawBrick, drawCapsule, drawHud, drawPaddle, paddleBounce, steer,
} from './bricksParts'

export { steer, paddleBounce }

const START_LIVES = 3
const KEY_SPEED = 270
const POINTER_SPEED = 800
const BASE_SPEED = 125
const MAX_SPEED = 240
const POWER_CHANCE = 0.2
const WIDE_TIME = 12
const SLOW_TIME = 8
const AUTO_LAUNCH = 4
const CAPSULES = 6

type Phase = 'serve' | 'play' | 'respawn' | 'clear' | 'dying'
type Capsule = { alive: boolean; x: number; y: number; kind: number }

export class Bricks implements Game {
  score = 0
  over: Game['over'] = null
  lives = START_LIVES
  level = 0
  phase: Phase = 'serve'
  paddleX = FIELD.w / 2
  paddleW: number = PADDLE.w
  remaining = 0
  readonly balls = Array.from({ length: MAX_BALLS }, () => new Ball())
  readonly hp = new Uint8Array(COLS * ROWS)
  /** Powers still running, by kind: wide, multi (never runs), slow */
  readonly timers = [0, 0, 0]
  private readonly top = new Uint8Array(COLS * ROWS)
  private readonly flash = new Float32Array(COLS * ROWS)
  private readonly capsules: Capsule[] = Array.from({ length: CAPSULES }, () => ({ alive: false, x: 0, y: 0, kind: 0 }))
  private readonly sparks = new Sparks()
  private t = 0
  private wait = 0
  private levelTime = 0
  private kills = 0
  private shake = 0
  private squash = 0
  /** Paddle speed in units of KEY_SPEED, so a sweep shoves the ball its way */
  private sweep = 0

  constructor(private env: GameEnv) {
    this.loadLevel()
    this.serve()
  }

  /** How fast the balls go: faster with each wall and each broken brick, slower under the slow power */
  get speed() {
    const pace = Math.min(MAX_SPEED, BASE_SPEED + this.level * 14 + this.kills * 0.9)
    return this.timers[2] > 0 ? pace * 0.7 : pace
  }

  step(input: Input) {
    this.t += TICK
    this.levelTime += TICK
    this.shake = Math.max(0, this.shake - TICK)
    this.squash = Math.max(0, this.squash - TICK * 6)
    this.sparks.update(TICK)
    for (let i = 0; i < this.flash.length; i++) this.flash[i] = Math.max(0, this.flash[i] - TICK)
    if (this.phase === 'dying') return this.dieSlowly()
    this.movePaddle(input)
    this.runTimers()
    if (this.phase === 'serve') this.waitToLaunch(input)
    else if (this.phase === 'play') this.play()
    else this.rest()
  }

  private loadLevel() {
    const rows = LAYOUTS[this.level]
    this.remaining = 0
    for (let i = 0; i < COLS * ROWS; i++) {
      const hp = Number(rows[Math.floor(i / COLS)]?.[i % COLS]) || 0
      this.hp[i] = this.top[i] = hp
      this.remaining += hp > 0 ? 1 : 0
    }
    this.flash.fill(0)
    this.capsules.forEach((c) => (c.alive = false))
    this.timers.fill(0)
    this.levelTime = 0
    this.kills = 0
  }

  private serve() {
    this.phase = 'serve'
    this.wait = 0
    this.balls.forEach((b) => (b.alive = false))
    this.balls[0].place(this.paddleX, PADDLE.y - BALL_R - 1)
  }

  private movePaddle({ held, pointer }: Input) {
    const dir = (held.has('right') ? 1 : 0) - (held.has('left') ? 1 : 0)
    if (dir) this.paddleX += dir * KEY_SPEED * TICK
    else if (pointer) this.paddleX += clamp(pointer.x - this.paddleX, -POINTER_SPEED * TICK, POINTER_SPEED * TICK)
    const goal = this.timers[0] > 0 ? PADDLE.wide : PADDLE.w
    this.paddleW += clamp(goal - this.paddleW, -150 * TICK, 150 * TICK)
    const before = this.paddleX
    this.paddleX = clamp(this.paddleX, this.paddleW / 2, FIELD.w - this.paddleW / 2)
    this.sweep = clamp((this.paddleX - before) / (KEY_SPEED * TICK), -1, 1)
  }

  private runTimers() {
    this.timers.forEach((left, i) => (this.timers[i] = Math.max(0, left - TICK)))
  }

  private waitToLaunch({ pressed, held }: Input) {
    this.wait += TICK
    const ball = this.balls[0]
    ball.x = this.paddleX
    if (!pressed.has('a') && this.wait < AUTO_LAUNCH) return
    // Held direction tilts the launch; otherwise a little either way
    const lean = (held.has('right') ? 1 : 0) - (held.has('left') ? 1 : 0) || (this.env.random() < 0.5 ? -0.3 : 0.3)
    ball.vx = lean * 0.5
    ball.vy = -1
    steer(ball, this.speed)
    this.phase = 'play'
    this.env.sfx('blop')
  }

  private rest() {
    this.wait -= TICK
    if (this.wait > 0) return
    if (this.phase === 'respawn') this.serve()
    else if (this.level + 1 >= LAYOUTS.length) this.finish('won')
    else {
      this.level += 1
      this.loadLevel()
      this.serve()
    }
  }

  private finish(result: 'won' | 'lost') {
    this.over = result
    this.env.sfx(result === 'won' ? 'chime' : 'buzz')
  }

  private dieSlowly() {
    this.wait -= TICK
    if (this.wait <= 0) this.finish('lost')
  }

  private play() {
    const speed = this.speed
    const steps = Math.ceil((speed * TICK) / 2)
    let alive = 0
    for (const ball of this.balls) {
      if (!ball.alive) continue
      for (let k = 0; k < steps && this.phase === 'play'; k++) this.substep(ball, steps)
      steer(ball, speed)
      ball.remember()
      if (ball.y > FIELD.h + BALL_R) ball.alive = false
      else alive += 1
    }
    this.moveCapsules()
    if (this.phase === 'play' && alive === 0) this.loseLife()
  }

  private substep(b: Ball, steps: number) {
    const [px, py] = [b.x, b.y]
    b.x += (b.vx * TICK) / steps
    if (b.x < BALL_R || b.x > FIELD.w - BALL_R) {
      b.x = clamp(b.x, BALL_R, FIELD.w - BALL_R)
      b.vx = -b.vx
      this.env.sfx('blip')
    } else if (this.brickInPath(b, true)) {
      b.x = px
      b.vx = -b.vx
    }
    b.y += (b.vy * TICK) / steps
    if (b.y < TOP + BALL_R) {
      b.y = TOP + BALL_R
      b.vy = Math.abs(b.vy)
      this.env.sfx('blip')
    } else if (this.brickInPath(b, false)) {
      b.y = py
      b.vy = -b.vy
    } else this.meetPaddle(b)
  }

  private meetPaddle(b: Ball) {
    const reach = this.paddleW / 2 + BALL_R * 0.6
    if (b.vy <= 0 || b.y + BALL_R < PADDLE.y || b.y - BALL_R > PADDLE.y + 2 || Math.abs(b.x - this.paddleX) > reach) return
    b.y = PADDLE.y - BALL_R
    // A little luck and the paddle's own motion keep a dead-centre rally from becoming a straight up-and-down loop
    const offset = (b.x - this.paddleX) / (this.paddleW / 2) + (this.env.random() - 0.5) * 0.2 + this.sweep * 0.15
    paddleBounce(b, offset, this.speed)
    this.squash = 1
    this.sparks.emit(b.x, PADDLE.y, 5, INK.white, 70, this.env.random)
    this.env.sfx('blop')
  }

  private brickAt(x: number, y: number) {
    const col = Math.floor((x - BRICK.x) / BRICK.w)
    const row = Math.floor((y - BRICK.y) / BRICK.h)
    if (col < 0 || col >= COLS || row < 0 || row >= ROWS) return -1
    return this.hp[row * COLS + col] > 0 ? row * COLS + col : -1
  }

  /** Looks at three points on the side the ball is heading and breaks the first brick there */
  private brickInPath(b: Ball, alongX: boolean) {
    const lead = (alongX ? Math.sign(b.vx) : Math.sign(b.vy)) * BALL_R
    for (const spread of [0, -2, 2]) {
      const i = alongX ? this.brickAt(b.x + lead, b.y + spread) : this.brickAt(b.x + spread, b.y + lead)
      if (i >= 0) {
        this.hitBrick(i)
        return true
      }
    }
    return false
  }

  private hitBrick(i: number) {
    const row = Math.floor(i / COLS)
    const x = BRICK.x + (i % COLS) * BRICK.w + BRICK.w / 2
    const y = BRICK.y + row * BRICK.h + BRICK.h / 2
    const color = brickColor(this.hp[i], row)
    this.hp[i] -= 1
    this.flash[i] = 0.1
    if (this.hp[i] > 0) {
      this.score += 5
      this.env.sfx('click')
      this.sparks.emit(x, y, 4, color, 60, this.env.random)
      return
    }
    this.score += 10 * this.top[i]
    this.kills += 1
    this.remaining -= 1
    this.shake = Math.max(this.shake, 0.1)
    this.env.sfx('beep')
    this.sparks.emit(x, y, 12, color, 110, this.env.random)
    if (this.remaining === 0) this.clearLevel()
    else if (this.env.random() < POWER_CHANCE) this.dropCapsule(x, y)
  }

  private clearLevel() {
    this.phase = 'clear'
    this.wait = 1.1
    this.score += 100
    this.balls.forEach((b) => (b.alive = false))
    this.capsules.forEach((c) => (c.alive = false))
    this.shake = 0.25
    this.env.sfx('chime')
    for (let k = 0; k < 8; k++) this.sparks.emit(20 + k * 40, 90, 8, POWERS[k % 3].color, 120, this.env.random)
  }

  private dropCapsule(x: number, y: number) {
    const slot = this.capsules.find((c) => !c.alive)
    if (!slot) return
    Object.assign(slot, { alive: true, x, y, kind: Math.floor(this.env.random() * POWERS.length) })
  }

  private moveCapsules() {
    for (const c of this.capsules) {
      if (!c.alive) continue
      c.y += 55 * TICK
      const caught = c.y + 5 >= PADDLE.y && c.y - 5 <= PADDLE.y + PADDLE.h && Math.abs(c.x - this.paddleX) < this.paddleW / 2 + 9
      if (caught) this.gain(c)
      if (caught || c.y > FIELD.h + 8) c.alive = false
    }
  }

  private gain(c: Capsule) {
    this.score += 20
    this.env.sfx('chime')
    this.sparks.emit(c.x, PADDLE.y, 10, POWERS[c.kind].color, 90, this.env.random)
    if (c.kind === 0) this.timers[0] = WIDE_TIME
    else if (c.kind === 2) this.timers[2] = SLOW_TIME
    else this.splitBalls()
  }

  /** Two more balls leave the first live one at an angle either side */
  private splitBalls() {
    const from = this.balls.find((b) => b.alive)
    if (!from) return
    for (const turn of [0.5, -0.5]) {
      const extra = this.balls.find((b) => !b.alive)
      if (!extra) return
      extra.place(from.x, from.y, from.vx * Math.cos(turn) - from.vy * Math.sin(turn), from.vx * Math.sin(turn) + from.vy * Math.cos(turn))
      steer(extra, this.speed)
    }
  }

  private loseLife() {
    this.lives -= 1
    this.shake = 0.3
    this.timers.fill(0)
    this.capsules.forEach((c) => (c.alive = false))
    if (this.lives > 0) {
      this.phase = 'respawn'
      this.wait = 0.8
      this.env.sfx('thud')
      return
    }
    this.phase = 'dying'
    this.wait = 1.2
    this.env.sfx('buzz')
    this.sparks.emit(this.paddleX, PADDLE.y, 40, INK.white, 160, this.env.random)
  }

  draw(ctx: CanvasRenderingContext2D) {
    clear(ctx)
    ctx.save()
    const jolt = this.shake * 30
    ctx.translate(Math.sin(this.t * 113) * jolt, Math.cos(this.t * 97) * jolt)
    rect(ctx, 0, TOP, FIELD.w, FIELD.h - TOP, INK.black)
    for (let i = 0; i < this.hp.length; i++) if (this.hp[i] > 0) drawBrick(ctx, i, this.hp[i], this.flash[i])
    for (const c of this.capsules) if (c.alive) drawCapsule(ctx, c.x, c.y, c.kind, this.t)
    if (this.phase !== 'dying') drawPaddle(ctx, this.paddleX, this.paddleW, this.squash)
    for (const ball of this.balls) if (ball.alive) drawBall(ctx, ball)
    this.sparks.draw(ctx)
    this.drawNotes(ctx)
    ctx.restore()
    drawHud(ctx, this.score, this.level, this.lives, this.timers)
  }

  private drawNotes(ctx: CanvasRenderingContext2D) {
    if (this.phase === 'serve' && Math.floor(this.t * 3) % 2 === 0) text(ctx, 'A  LAUNCH', FIELD.w / 2, PADDLE.y - 22, INK.yellow, 10)
    if (this.levelTime < 1.6 && this.phase !== 'clear') text(ctx, `LEVEL ${this.level + 1}`, FIELD.w / 2, 160, INK.grey, 14)
  }
}

export const bricks: GameDef = {
  id: 'bricks',
  title: 'Bricks',
  hint: 'arrows or mouse · A launches · catch power-ups',
  icon: (ctx) => {
    ;[INK.red, INK.yellow, INK.green].forEach((color, row) => {
      for (let col = 0; col < 4; col++) rect(ctx, 1 + col * 12, 3 + row * 6, 10, 4, color)
    })
    line(ctx, 30, 20, 34, 27, INK.grey, 1)
    disc(ctx, 35, 28, 2.5, INK.white)
    rect(ctx, 14, 32, 20, 4, INK.white)
    rect(ctx, 14, 32, 3, 4, INK.blue)
    rect(ctx, 31, 32, 3, 4, INK.blue)
  },
  create: (env) => new Bricks(env),
}

import { INK, clamp, disc, line, rect, text } from './draw'
import { FIELD, TICK, type Game, type GameDef, type GameEnv, type Input } from './game'
import { GROUND, HORSE_X, STRIP, Specks, band, daylight, drawGround, drawHorse, drawRange, drawRaven, drawRock, drawSky, mix, type Obstacle } from './runnerParts'

const START_SPEED = 170
const MAX_SPEED = 380
const RAMP = 2.6
const JUMP_SPEED = 350
const DYING = 1
/** Rising gravity while the button is held (high jump), after it is let go (short hop), and when pressing down */
const G_HOLD = 760
const G_HOP = 2400
const G_DIVE = 3600
/** A tap still rises this long, so even a quick tap clears the tallest rock */
const MIN_RISE = 0.08
const BOX = { stand: { w: 22, h: 28 }, duck: { w: 26, h: 14 } }

/** Units per second at `t` seconds into the run */
export const speedAt = (t: number) => Math.min(MAX_SPEED, START_SPEED + RAMP * t)

/** Empty ground between one obstacle's far edge and the next, for roll `r` in [0, 1): never under 0.85 s of running */
export const gapAfter = (speed: number, r: number) => speed * (0.85 + 0.95 * r)

/** Ravens only come after a calm opening, then more often */
export const ravenChance = (t: number) => (t < 12 ? 0 : Math.min(0.4, 0.15 + (t - 12) * 0.005))

/** Does a horse `height` above the ground (ducking or not) touch this obstacle? Edges are forgiving. */
export function hits(height: number, ducking: boolean, o: Obstacle) {
  const box = ducking ? BOX.duck : BOX.stand
  const left = HORSE_X + 5
  const { lo, hi } = band(o)
  return left + box.w > o.x + 3 && left < o.x + o.w - 3 && height < hi && height + box.h > lo
}

class Runner implements Game {
  over: Game['over'] = null
  readonly obstacles: Obstacle[] = []
  /** Height of the feet above the ground, and how fast it is changing (up is positive) */
  height = 0
  private vy = 0
  private rise = 0
  private coyote = 0
  private buffer = 0
  private clock = 0
  private dist = 0
  private until = 340
  private phase = 0
  private ducking = false
  private squash = 0
  private shake = 0
  private flash = 0
  private dyingFor = -1
  private spin = 0
  private drift = 0
  private dust = 0
  private milestone = 0
  private readonly specks = new Specks()

  constructor(private env: GameEnv) {}

  get score() {
    return Math.floor(this.dist / 10)
  }

  get speed() {
    return speedAt(this.clock)
  }

  step(input: Input) {
    this.specks.update(TICK)
    this.shake = Math.max(0, this.shake - TICK)
    this.flash = Math.max(0, this.flash - TICK)
    this.milestone = Math.max(0, this.milestone - TICK)
    this.squash *= 0.86
    if (this.dyingFor >= 0) return this.stepDying()
    this.clock += TICK
    this.control(input)
    this.physics(input)
    this.advance()
    this.checkHit()
  }

  private control({ pressed, held }: Input) {
    this.buffer = pressed.has('a') || pressed.has('up') ? 0.1 : this.buffer - TICK
    this.coyote = this.height === 0 ? 0.08 : this.coyote - TICK
    this.ducking = this.height === 0 && held.has('down')
    if (this.buffer > 0 && this.coyote > 0 && !this.ducking) this.jump()
  }

  private jump() {
    this.vy = JUMP_SPEED
    this.rise = 0
    this.buffer = 0
    this.coyote = 0
    this.squash = 0.28
    this.env.sfx('blip')
    this.kick(4)
  }

  private physics({ held }: Input) {
    if (this.height === 0 && this.vy === 0) return
    this.rise += TICK
    const holding = held.has('a') || held.has('up')
    const lifting = this.vy > 0 && (holding || this.rise < MIN_RISE)
    this.vy -= (lifting ? G_HOLD : held.has('down') ? G_DIVE : G_HOP) * TICK
    this.height += this.vy * TICK
    if (this.height > 0) return
    if (this.vy < -200) {
      this.squash = -0.3
      this.env.sfx('blop')
      this.kick(5)
    }
    this.height = 0
    this.vy = 0
  }

  /** Puffs of dust at the hooves */
  private kick(n: number) {
    for (let i = 0; i < n; i++) this.specks.emit(HORSE_X + 6 + i * 3, GROUND - 2, -40 - this.env.random() * 80, -20 - this.env.random() * 40, 0.35, 3, '#8a7a6a', 60)
  }

  private advance() {
    const move = this.speed * TICK
    this.dist += move
    this.phase += move * 0.07
    this.until -= move
    if (this.until <= 0) this.spawn()
    this.obstacles.forEach((o) => (o.x -= move))
    while (this.obstacles.length && this.obstacles[0].x + this.obstacles[0].w < -10) this.obstacles.shift()
    this.dust -= TICK
    if (this.height === 0 && this.dust <= 0) {
      this.dust = 0.09
      this.kick(1)
    }
    const crossed = Math.floor(this.score / 250) > Math.floor((this.score - move / 10) / 250)
    if (crossed && this.score > 0) {
      this.milestone = 0.5
      this.env.sfx('chime')
    }
  }

  private spawn() {
    const r = this.env.random
    const raven = r() < ravenChance(this.clock)
    const wide = 10 + Math.min(14, this.clock / 6)
    const o: Obstacle = raven ? { kind: 'raven', x: FIELD.w + 10, w: 28, h: 14 } : { kind: 'rock', x: FIELD.w + 10, w: Math.round(16 + r() * wide), h: Math.round(16 + r() * 16) }
    this.obstacles.push(o)
    this.until = o.w + gapAfter(this.speed, r())
  }

  private checkHit() {
    if (!this.obstacles.some((o) => hits(this.height, this.ducking, o))) return
    this.dyingFor = 0
    this.vy = 260
    this.shake = 0.35
    this.flash = 0.1
    this.env.sfx('buzz')
    this.env.sfx('thud')
    for (let i = 0; i < 16; i++) {
      const color = i % 3 ? INK.orange : INK.purple
      this.specks.emit(HORSE_X + 14, GROUND - this.height - 12, (this.env.random() - 0.3) * 200, -60 - this.env.random() * 180, 0.7, 3, color, 420)
    }
  }

  private stepDying() {
    this.dyingFor += TICK
    const slow = Math.max(0, 1 - this.dyingFor * 2.5)
    this.obstacles.forEach((o) => (o.x -= this.speed * slow * TICK))
    this.drift -= 50 * slow * TICK
    if (this.height > 0 || this.vy > 0) {
      this.vy -= 1500 * TICK
      this.height = Math.max(0, this.height + this.vy * TICK)
      this.spin = Math.min(1.45, this.spin + 8 * TICK)
    }
    if (this.dyingFor >= DYING) this.over = 'lost'
  }

  draw(ctx: CanvasRenderingContext2D) {
    const light = daylight(this.clock)
    ctx.save()
    if (this.shake > 0) ctx.translate(Math.sin(this.clock * 90 + this.dyingFor * 90) * this.shake * 14, Math.cos(this.dyingFor * 130) * this.shake * 10)
    drawSky(ctx, light, this.clock)
    drawRange(ctx, this.dist, light)
    drawGround(ctx, this.dist, light)
    this.obstacles.forEach((o) => (o.kind === 'rock' ? drawRock(ctx, o) : drawRaven(ctx, o, this.clock)))
    const pose = { x: HORSE_X + this.drift, feet: GROUND - this.height, phase: this.phase, air: this.height > 0, sq: this.squash, duck: this.ducking, spin: this.spin }
    if (this.dyingFor < 0 || Math.floor(this.dyingFor * 14) % 2 === 0) drawHorse(ctx, pose)
    this.specks.draw(ctx)
    if (this.clock < 3.2) this.drawHint(ctx)
    ctx.restore()
    this.drawStrip(ctx)
    if (this.flash > 0) {
      ctx.globalAlpha = clamp(this.flash * 6, 0, 0.7)
      rect(ctx, 0, 0, FIELD.w, FIELD.h, INK.white)
      ctx.globalAlpha = 1
    }
  }

  private drawHint(ctx: CanvasRenderingContext2D) {
    const color = this.clock > 2.4 ? INK.grey : INK.white
    text(ctx, 'A / UP  jump   (hold = higher)', FIELD.w / 2, 100, color, 11)
    text(ctx, 'DOWN  duck', FIELD.w / 2, 116, color, 11)
  }

  private drawStrip(ctx: CanvasRenderingContext2D) {
    rect(ctx, 0, 0, FIELD.w, STRIP, INK.black)
    line(ctx, 0, STRIP, FIELD.w, STRIP, INK.slate, 1)
    text(ctx, 'SPEED', 6, 8, INK.grey, 10, 'left')
    const fill = (this.speed - START_SPEED) / (MAX_SPEED - START_SPEED)
    rect(ctx, 48, 5, 50, 6, INK.slate)
    rect(ctx, 48, 5, 50 * fill, 6, mix('#4dff8e', '#ff5a52', fill))
    text(ctx, `${String(this.score).padStart(5, '0')} m`, FIELD.w - 6, 8, this.milestone > 0 ? INK.yellow : INK.white, 12, 'right')
  }
}

/** A tiny scene that reads at 48 x 36: volcano, horse, rock */
function icon(ctx: CanvasRenderingContext2D) {
  rect(ctx, 0, 0, 48, 36, '#3f8fd0')
  ctx.fillStyle = '#6b8fa8'
  ctx.beginPath()
  ctx.moveTo(14, 30)
  ctx.lineTo(28, 6)
  ctx.lineTo(34, 6)
  ctx.lineTo(48, 30)
  ctx.fill()
  rect(ctx, 28, 4, 6, 3, INK.orange)
  disc(ctx, 8, 8, 4, INK.yellow)
  rect(ctx, 0, 30, 48, 6, '#352f2b')
  ctx.save()
  ctx.translate(1, 6)
  ctx.scale(0.85, 0.85)
  drawHorse(ctx, { x: 0, feet: 30, phase: 0.8, air: false, sq: 0, duck: false, spin: 0 })
  ctx.restore()
  drawRock(ctx, { kind: 'rock', x: 34, w: 11, h: 11 }, 30)
}

export const runner: GameDef = {
  id: 'runner',
  title: 'Runner',
  hint: 'a/up jump (hold = higher) · down duck',
  icon,
  create: (env) => new Runner(env),
}

export { Runner }

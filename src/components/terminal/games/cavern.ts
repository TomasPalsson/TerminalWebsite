import { COL, Cave, Sparks, chainMultiplier, touches } from './cavernParts'
import { INK, clamp, clear, disc, rect, text } from './draw'
import { FIELD, TICK, type Game, type GameDef, type GameEnv, type Input } from './game'

const SHIP_X = 72
const RADIUS = 5
const LIVES = 3
const PULL = 500
const SINK = 400
const MAX_V = 135
/** Scroll speed: starts gentle, climbs fast, then creeps up so long runs keep getting harder */
const speedAt = (t: number) => Math.min(178, 72 + t * 2.4) + Math.min(37, Math.max(0, t - 44) * 0.1)
/** Without a first press the ship hovers, so nobody dies before reading the screen */
const HOVER_FOR = 3.5

export class Cavern implements Game {
  score = 0
  over: Game['over'] = null
  lives = LIVES
  y = FIELD.h / 2
  vy = 0
  cave: Cave
  private sparks = new Sparks()
  private t = 0
  private dist = 0
  private bonus = 0
  private chain = 0
  private waiting = true
  private invuln = 0
  private dying = -1
  private shake = 0
  private flash = 0
  private shakeX = 0
  private shakeY = 0
  private thrust = false
  private embers: { x: number; y: number }[]

  constructor(private env: GameEnv) {
    this.cave = new Cave(env.random)
    this.embers = Array.from({ length: 26 }, () => ({ x: env.random() * 400, y: 20 + env.random() * 200 }))
    this.cave.ensure(Math.ceil((FIELD.w + 20) / COL))
  }

  /** Slice index under the ship */
  private get index() {
    return Math.floor((this.dist + SHIP_X) / COL)
  }

  /** Where the free middle of the passage is, a little ahead; bots and tests steer by it */
  ahead(units = 30) {
    return this.cave.centre(this.index + Math.round(units / COL))
  }

  step({ held, pressed }: Input) {
    this.sparks.step(TICK)
    this.shake = Math.max(0, this.shake - TICK)
    this.flash = Math.max(0, this.flash - TICK * 3)
    this.shakeX = this.shake > 0 ? (this.env.random() - 0.5) * this.shake * 40 : 0
    this.shakeY = this.shake > 0 ? (this.env.random() - 0.5) * this.shake * 40 : 0
    if (this.dying >= 0) {
      this.die()
      return
    }
    this.t += TICK
    this.invuln = Math.max(0, this.invuln - TICK)
    this.thrust = held.has('a') || held.has('up')
    if (this.waiting && (pressed.has('a') || pressed.has('up') || this.thrust || this.t > HOVER_FOR)) this.waiting = false
    this.dist += speedAt(this.t) * TICK
    this.cave.ensure(this.index + Math.ceil(FIELD.w / COL) + 2)
    this.cave.trim(Math.floor(this.dist / COL) - 2)
    this.fly()
    if (this.invuln === 0 && this.touchingWall()) this.crash()
    this.gather()
    this.score = this.bonus + Math.floor(this.dist / 25)
  }

  private fly() {
    if (this.waiting) {
      this.y = FIELD.h / 2 + Math.sin(this.t * 4) * 4
      return
    }
    this.vy = clamp(this.vy + (this.thrust ? -PULL : SINK) * TICK, -MAX_V, MAX_V)
    this.y += this.vy * TICK
    // Always a little glow behind; a plume while the engine is on
    if (this.thrust || Math.floor(this.t * 60) % 3 === 0) {
      const r = this.env.random()
      this.sparks.emit(SHIP_X - 7, this.y + (r - 0.5) * 3, -70 - r * 50, this.thrust ? 20 + r * 20 : -10, 0.25 + r * 0.2, this.thrust ? 3 : 2, this.thrust ? INK.yellow : INK.orange)
    }
  }

  private touchingWall() {
    const from = Math.floor((this.dist + SHIP_X - RADIUS) / COL)
    const to = Math.floor((this.dist + SHIP_X + RADIUS) / COL)
    for (let i = from; i <= to; i++) {
      const s = this.cave.at(i)
      if (this.y - RADIUS < s.top || this.y + RADIUS > s.bot) return true
    }
    return false
  }

  private crash() {
    this.lives -= 1
    this.chain = 0
    this.shake = 0.35
    this.flash = 1
    this.sparks.burst(SHIP_X, this.y, 26, 150, INK.orange, this.env.random)
    this.sparks.burst(SHIP_X, this.y, 12, 90, INK.white, this.env.random)
    if (this.lives <= 0) {
      this.dying = 0
      this.env.sfx('buzz')
      return
    }
    this.env.sfx('thud')
    // Put the ship back in open air, and give it time to get going
    this.y = this.cave.centre(this.index)
    this.vy = 0
    this.invuln = 1.7
  }

  private die() {
    this.dying += TICK
    if (this.dying > 0.9) this.over = 'lost'
  }

  private gather() {
    for (const c of this.cave.crystals) {
      // Letting one slip past breaks the chain, so a high multiplier has to be earned
      if (!c.taken && !c.missed && c.x < this.dist + SHIP_X - 12) {
        c.missed = true
        this.chain = 0
      }
      if (!touches(this.dist + SHIP_X, this.y, c)) continue
      c.taken = true
      this.chain += 1
      const worth = 10 * chainMultiplier(this.chain)
      this.bonus += worth
      this.env.sfx(this.chain % 3 === 0 ? 'chime' : 'clink')
      this.sparks.burst(c.x - this.dist, c.y, 12, 110, INK.blue, this.env.random)
      this.sparks.burst(c.x - this.dist, c.y, 4, 70, INK.white, this.env.random)
    }
  }

  draw(ctx: CanvasRenderingContext2D) {
    clear(ctx, INK.black)
    ctx.save()
    ctx.translate(this.shakeX, this.shakeY)
    this.drawEmbers(ctx)
    this.drawWalls(ctx)
    this.drawCrystals(ctx)
    if (this.dying < 0 && !(this.invuln > 0 && Math.floor(this.invuln * 14) % 2)) this.drawShip(ctx)
    this.sparks.draw(ctx)
    ctx.restore()
    if (this.flash > 0) {
      ctx.save()
      ctx.globalAlpha = this.flash * 0.35
      rect(ctx, 0, 0, FIELD.w, FIELD.h, INK.white)
      ctx.restore()
    }
    this.drawHud(ctx)
    if (this.t < 1 || this.waiting) this.drawHint(ctx)
  }

  private drawEmbers(ctx: CanvasRenderingContext2D) {
    for (const e of this.embers) {
      const x = (((e.x - this.dist * 0.3) % 400) + 400) % 400 - 40
      rect(ctx, x, e.y, 2, 2, '#4a2012')
    }
  }

  private drawWalls(ctx: CanvasRenderingContext2D) {
    const start = Math.floor(this.dist / COL)
    for (let i = start; i <= start + FIELD.w / COL + 1; i++) {
      const s = this.cave.at(i)
      const x = i * COL - this.dist
      rect(ctx, x, 0, COL + 1, s.top, '#22110c')
      rect(ctx, x, s.bot, COL + 1, FIELD.h - s.bot, '#22110c')
      rect(ctx, x, s.top - 3, COL + 1, 3, '#c2371f')
      rect(ctx, x, s.top - 1, COL + 1, 1, INK.orange)
      rect(ctx, x, s.bot, COL + 1, 3, '#c2371f')
      rect(ctx, x, s.bot, COL + 1, 1, INK.orange)
    }
    ctx.save()
    ctx.globalAlpha = 0.14
    for (let i = start; i <= start + FIELD.w / COL + 1; i++) {
      const s = this.cave.at(i)
      const x = i * COL - this.dist
      rect(ctx, x, s.top, COL + 1, 10, INK.orange)
      rect(ctx, x, s.bot - 10, COL + 1, 10, INK.orange)
    }
    ctx.restore()
  }

  private drawCrystals(ctx: CanvasRenderingContext2D) {
    for (const c of this.cave.crystals) {
      const x = c.x - this.dist
      if (c.taken || x < -10 || x > FIELD.w + 10) continue
      const pulse = 5.5 + Math.sin(this.t * 7 + c.x * 0.1) * 1.2
      ctx.fillStyle = INK.blue
      ctx.beginPath()
      ctx.moveTo(x, c.y - pulse - 2)
      ctx.lineTo(x + pulse * 0.7, c.y)
      ctx.lineTo(x, c.y + pulse + 2)
      ctx.lineTo(x - pulse * 0.7, c.y)
      ctx.closePath()
      ctx.fill()
      rect(ctx, x - 1, c.y - pulse * 0.6, 2, pulse * 0.7, INK.white)
    }
  }

  private drawShip(ctx: CanvasRenderingContext2D) {
    ctx.save()
    ctx.translate(SHIP_X, this.y)
    ctx.rotate((this.vy / MAX_V) * 0.45)
    // Stretches along its motion, squashes when it turns
    const stretch = Math.abs(this.vy) / 700
    ctx.scale(1.3 + stretch * 0.4, 1.3 - stretch * 0.4)
    if (this.thrust) {
      ctx.fillStyle = INK.orange
      ctx.beginPath()
      ctx.moveTo(-5, -2.5)
      ctx.lineTo(-11 - (Math.floor(this.t * 40) % 3) * 2, 0)
      ctx.lineTo(-5, 2.5)
      ctx.fill()
    }
    ctx.fillStyle = INK.yellow
    ctx.beginPath()
    ctx.moveTo(8, 0)
    ctx.lineTo(-6, -5.5)
    ctx.lineTo(-3, 0)
    ctx.lineTo(-6, 5.5)
    ctx.closePath()
    ctx.fill()
    rect(ctx, 0, -1.5, 3, 3, INK.black)
    ctx.restore()
  }

  private drawHud(ctx: CanvasRenderingContext2D) {
    rect(ctx, 0, 0, FIELD.w, 12, INK.black)
    text(ctx, String(this.score), 5, 6.5, INK.white, 10, 'left')
    const mult = chainMultiplier(this.chain)
    if (mult > 1) text(ctx, `x${mult}`, 160, 6.5, INK.blue, 10)
    for (let i = 0; i < LIVES; i++) rect(ctx, FIELD.w - 10 - i * 11, 3, 7, 7, i < this.lives ? INK.red : INK.slate)
  }

  private drawHint(ctx: CanvasRenderingContext2D) {
    text(ctx, 'HOLD A OR UP TO RISE', 210, 176, INK.white, 11)
    text(ctx, 'LET GO TO SINK', 210, 191, INK.grey, 10)
  }
}

export const cavern: GameDef = {
  id: 'cavern',
  title: 'Cavern',
  hint: 'hold a or up to rise · grab crystals',
  icon: (ctx) => {
    rect(ctx, 0, 0, 48, 36, INK.night)
    ctx.fillStyle = '#22110c'
    ctx.beginPath()
    ctx.moveTo(0, 0)
    ctx.lineTo(48, 0)
    ctx.lineTo(48, 9)
    ctx.lineTo(34, 8)
    ctx.lineTo(28, 17)
    ctx.lineTo(20, 8)
    ctx.lineTo(0, 12)
    ctx.closePath()
    ctx.fill()
    ctx.beginPath()
    ctx.moveTo(0, 36)
    ctx.lineTo(0, 28)
    ctx.lineTo(14, 30)
    ctx.lineTo(22, 24)
    ctx.lineTo(36, 29)
    ctx.lineTo(48, 26)
    ctx.lineTo(48, 36)
    ctx.closePath()
    ctx.fill()
    rect(ctx, 0, 11, 20, 2, INK.orange)
    rect(ctx, 0, 27, 14, 2, INK.orange)
    ctx.fillStyle = INK.blue
    ctx.beginPath()
    ctx.moveTo(38, 12)
    ctx.lineTo(42, 18)
    ctx.lineTo(38, 24)
    ctx.lineTo(34, 18)
    ctx.closePath()
    ctx.fill()
    ctx.fillStyle = INK.yellow
    ctx.beginPath()
    ctx.moveTo(24, 18)
    ctx.lineTo(10, 12)
    ctx.lineTo(13, 18)
    ctx.lineTo(10, 24)
    ctx.closePath()
    ctx.fill()
    disc(ctx, 5, 18, 1.5, INK.orange)
  },
  create: (env) => new Cavern(env),
}

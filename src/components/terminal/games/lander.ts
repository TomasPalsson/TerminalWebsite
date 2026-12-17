import { INK, clamp, clear, disc, rect, text } from './draw'
import { FIELD, TICK, type Game, type GameDef, type GameEnv, type Input } from './game'
import { LIMITS, Sparks, drawShip, drawTerrain, heightAt, judgeLanding, makeTerrain, type Terrain } from './landerParts'

const THRUST = 62
const TURN = 2.4
const MAX_TILT = 1.4
const BURN = 14
const TOP = 22
const FOOT = 7
/** Points that must stay out of the ground: both feet, the two top corners and the dome */
const HULL = [[-FOOT, 7], [FOOT, 7], [-5, -4], [5, -4], [0, -9]] as const
const STRIP = 15

type Phase = 'fly' | 'landed' | 'crash'

export const gravityFor = (level: number) => Math.min(38, 22 + level * 1.6)
export const fuelFor = (level: number) => Math.max(60, 100 - level * 4)

export class Lander implements Game {
  score = 0
  over: Game['over'] = null
  lives = 3
  level = 0
  fuel = fuelFor(0)
  phase: Phase = 'fly'
  message = ''
  terrain: Terrain
  x = 160
  y = 40
  vx = 0
  vy = 0
  angle = 0
  private timer = 0
  private t = 0
  private shake = 0
  private flash = 0
  private flame = 0
  private hum = 0
  private lowWarned = false
  private sparks = new Sparks()
  private stars: number[] = []

  constructor(private env: GameEnv) {
    for (let i = 0; i < 40; i++) this.stars.push(env.random() * FIELD.w, 20 + env.random() * 120)
    this.terrain = makeTerrain(0, env.random)
    this.launch()
  }

  /** A fresh craft up high; a long way from the rocks, so the first seconds are only falling */
  private launch() {
    const drift = Math.min(10 + this.level * 2, 24)
    this.x = 70 + this.env.random() * 180
    this.y = 40
    this.vx = (this.env.random() - 0.5) * 2 * drift
    this.vy = 0
    this.angle = 0
    this.fuel = fuelFor(this.level)
    this.lowWarned = false
    this.phase = 'fly'
    this.t = 0
  }

  step(input: Input) {
    this.t += TICK
    this.shake = Math.max(0, this.shake - TICK)
    this.flash = Math.max(0, this.flash - TICK)
    this.sparks.update(TICK)
    if (this.phase === 'fly') return this.fly(input)
    this.timer -= TICK
    if (this.timer > 0) return
    if (this.phase === 'landed') {
      this.level += 1
      this.terrain = makeTerrain(this.level, this.env.random)
    } else if (this.lives <= 0) {
      this.over = 'lost'
      return
    }
    this.message = ''
    this.launch()
  }

  private fly(input: Input) {
    const turn = (input.held.has('right') ? 1 : 0) - (input.held.has('left') ? 1 : 0)
    this.angle = clamp(this.angle + turn * TURN * TICK, -MAX_TILT, MAX_TILT)
    const burning = (input.held.has('up') || input.held.has('a')) && this.fuel > 0
    this.flame = burning ? 0.4 + this.env.random() * 0.6 : 0
    if (burning) this.burn()
    this.vy += gravityFor(this.level) * TICK
    this.x = clamp(this.x + this.vx * TICK, 8, FIELD.w - 8)
    this.y = Math.max(TOP, this.y + this.vy * TICK)
    if (this.x <= 8 || this.x >= FIELD.w - 8) this.vx = 0
    if (this.y <= TOP) this.vy = Math.max(0, this.vy)
    if (this.touches()) this.touchdown()
  }

  private burn() {
    const [s, c] = [Math.sin(this.angle), Math.cos(this.angle)]
    this.vx += s * THRUST * TICK
    this.vy -= c * THRUST * TICK
    this.fuel = Math.max(0, this.fuel - BURN * TICK)
    this.sparks.emit(this.x - s * 9, this.y + c * 9, this.vx - s * 50 + (this.env.random() - 0.5) * 30, this.vy + c * 50, 0.35, 1 + Math.floor(this.env.random() * 2))
    this.hum -= TICK
    if (this.hum <= 0) {
      this.env.sfx('whoosh')
      this.hum = 0.5
    }
    if (this.fuel < 25 && !this.lowWarned) {
      this.lowWarned = true
      this.env.sfx('alarm')
    }
  }

  private point(i: number, out: { x: number; y: number }) {
    const [lx, ly] = HULL[i]
    const [s, c] = [Math.sin(this.angle), Math.cos(this.angle)]
    out.x = this.x + lx * c - ly * s
    out.y = this.y + lx * s + ly * c
  }

  private touches(): boolean {
    const p = { x: 0, y: 0 }
    for (let i = 0; i < HULL.length; i++) {
      this.point(i, p)
      if (p.y >= heightAt(this.terrain.ys, p.x)) return true
    }
    return false
  }

  /** How many of the two feet stand inside one pad, and which pad */
  private padUnderFeet() {
    const p = { x: 0, y: 0 }
    let best = { count: 0, pad: this.terrain.pads[0] }
    for (const pad of this.terrain.pads) {
      let count = 0
      for (let i = 0; i < 2; i++) {
        this.point(i, p)
        if (p.x >= pad.x0 && p.x <= pad.x1) count += 1
      }
      if (count > best.count) best = { count, pad }
    }
    return best
  }

  private touchdown() {
    const { count, pad } = this.padUnderFeet()
    const why = judgeLanding({ vx: this.vx, vy: this.vy, angle: this.angle, feetOnPad: count })
    this.flame = 0
    if (why) return this.crash(why)
    const gain = pad.mult * 100 + Math.round(this.fuel)
    this.score += gain
    this.message = `+${gain}  x${pad.mult} PAD`
    this.phase = 'landed'
    this.timer = 1.3
    this.angle = 0
    this.y = pad.y - FOOT
    this.vx = 0
    this.vy = 0
    this.env.sfx('chime')
    for (let i = 0; i < 14; i++) this.sparks.emit(this.x + (i - 7) * 2, pad.y, (i - 7) * 9, -20 - this.env.random() * 25, 0.6, 4)
  }

  private crash(why: string) {
    this.lives -= 1
    this.message = why
    this.phase = 'crash'
    this.timer = 1.6
    this.shake = 0.45
    this.flash = 0.12
    this.env.sfx('flare')
    this.env.sfx('thud')
    for (let i = 0; i < 70; i++) {
      const a = this.env.random() * Math.PI * 2
      const v = 20 + this.env.random() * 90
      this.sparks.emit(this.x, this.y, Math.cos(a) * v, Math.sin(a) * v - 30, 0.5 + this.env.random() * 0.9, 1 + Math.floor(this.env.random() * 4))
    }
  }

  draw(ctx: CanvasRenderingContext2D) {
    clear(ctx, INK.black)
    ctx.save()
    const k = this.shake * 14
    ctx.translate(Math.sin(this.t * 90) * k, Math.cos(this.t * 70) * k)
    this.drawStars(ctx)
    disc(ctx, 276, 48, 11, INK.slate)
    disc(ctx, 273, 45, 4, INK.night)
    drawTerrain(ctx, this.terrain)
    if (this.phase !== 'crash') this.drawCraft(ctx)
    this.sparks.draw(ctx)
    ctx.restore()
    if (this.flash > 0) {
      ctx.globalAlpha = 0.5
      rect(ctx, 0, 0, FIELD.w, FIELD.h, INK.white)
      ctx.globalAlpha = 1
    }
    this.drawNotes(ctx)
    this.drawStrip(ctx)
  }

  private drawStars(ctx: CanvasRenderingContext2D) {
    for (let i = 0; i < this.stars.length; i += 2) {
      const twinkle = Math.floor(this.t * 2 + i) % 3 === 0
      rect(ctx, this.stars[i], this.stars[i + 1], 1, 1, twinkle ? INK.grey : INK.slate)
    }
  }

  private drawCraft(ctx: CanvasRenderingContext2D) {
    ctx.save()
    ctx.translate(this.x, this.y)
    ctx.rotate(this.angle)
    drawShip(ctx, this.flame)
    ctx.restore()
  }

  private drawNotes(ctx: CanvasRenderingContext2D) {
    if (this.phase === 'fly' && this.t < 4 && this.level === 0 && this.lives === 3) {
      // Low on the screen, in the rock, so the craft never flies through it
      text(ctx, 'UP/A BURN  < > TILT  LAND ON A PAD', FIELD.w / 2, 232, INK.white, 9)
    }
    if (this.phase === 'fly' && this.fuel <= 0) text(ctx, 'NO FUEL', FIELD.w / 2, 40, this.t % 0.5 < 0.25 ? INK.red : INK.white, 12)
    if (this.phase === 'landed') text(ctx, this.message, FIELD.w / 2, 60 - (1.3 - this.timer) * 10, INK.green, 12)
    if (this.phase === 'crash') text(ctx, this.message, FIELD.w / 2, 60, INK.red, 12)
  }

  private drawStrip(ctx: CanvasRenderingContext2D) {
    rect(ctx, 0, 0, FIELD.w, STRIP, '#000')
    const near = (v: number, limit: number) => (v > limit ? INK.red : v > limit * 0.8 ? INK.yellow : INK.green)
    const deg = Math.abs(Math.round((this.angle * 180) / Math.PI))
    text(ctx, String(this.score).padStart(5, '0'), 4, 8, INK.white, 10, 'left')
    text(ctx, `V${String(Math.max(0, Math.round(this.vy))).padStart(2, ' ')}`, 62, 8, near(this.vy, LIMITS.vy), 10, 'left')
    text(ctx, `H${String(Math.abs(Math.round(this.vx))).padStart(2, ' ')}`, 100, 8, near(Math.abs(this.vx), LIMITS.vx), 10, 'left')
    text(ctx, `A${String(deg).padStart(2, ' ')}`, 138, 8, near(deg, LIMITS.deg), 10, 'left')
    text(ctx, 'F', 180, 8, INK.grey, 10, 'left')
    rect(ctx, 190, 4, 64, 7, INK.slate)
    rect(ctx, 190, 4, (64 * this.fuel) / 100, 7, this.fuel < 25 ? INK.red : INK.orange)
    for (let i = 0; i < this.lives; i++) rect(ctx, 270 + i * 16, 4, 10, 7, INK.white)
  }
}

export const lander: GameDef = {
  id: 'lander',
  title: 'Lander',
  hint: 'arrows tilt and burn · land softly on a pad',
  icon: (ctx) => {
    ctx.fillStyle = '#15303c'
    ctx.beginPath()
    ctx.moveTo(0, 36)
    ;[[0, 28], [10, 30], [16, 33], [20, 33], [30, 33], [34, 28], [44, 31], [48, 26], [48, 36]].forEach(([x, y]) => ctx.lineTo(x, y))
    ctx.closePath()
    ctx.fill()
    rect(ctx, 16, 32, 18, 3, INK.green)
    rect(ctx, 20, 14, 10, 8, INK.white)
    rect(ctx, 20, 19, 10, 2, INK.grey)
    disc(ctx, 25, 13, 4, INK.blue)
    rect(ctx, 17, 22, 2, 9, INK.grey)
    rect(ctx, 31, 22, 2, 9, INK.grey)
    rect(ctx, 23, 22, 4, 3, INK.orange)
    rect(ctx, 4, 6, 2, 2, INK.slate)
    rect(ctx, 40, 4, 2, 2, INK.grey)
  },
  create: (env) => new Lander(env),
}

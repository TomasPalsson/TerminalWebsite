import { INK, clear, disc, rect, text } from './draw'
import { FIELD, TICK, type Game, type GameDef, type GameEnv, type Input } from './game'
import { CENTER, PADS, SPARK_WHITE, Sparks, drawCross, drawPad, padAt, period } from './echoParts'

export type Phase = 'intro' | 'show' | 'input' | 'clear' | 'miss'

export const WIN_LENGTH = 20
export const LIVES = 3
const INTRO = 0.9
/** Quiet before a sequence starts, so the first light is not missed */
const LEAD = 0.45
const CLEAR = 0.75
const MISS = 1.25

class Echo implements Game {
  score = 0
  over: Game['over'] = null
  phase: Phase = 'intro'
  seq: number[] = []
  /** How many of the sequence the player has repeated */
  at = 0
  lives = LIVES
  /** Furthest step reached this round, so replaying after a slip cannot score the same presses twice */
  private best = 0
  private t = 0
  private shown = -1
  private wrong = -1
  private clock = 0
  private shake = 0
  private flash = 0
  private ring = 0
  private glow = [0, 0, 0, 0]
  private rate = [0, 0, 0, 0]
  private sparks = new Sparks()

  constructor(private env: GameEnv) {
    this.seq.push(this.pick())
  }

  private pick() {
    return Math.min(3, Math.floor(this.env.random() * 4))
  }

  step(input: Input) {
    this.clock += TICK
    this.t += TICK
    this.fade()
    if (this.phase === 'intro' && this.t >= INTRO) this.watch()
    else if (this.phase === 'show') this.stepShow()
    else if (this.phase === 'input') this.stepInput(input)
    else if (this.phase === 'clear' && this.t >= CLEAR) this.nextRound()
    else if (this.phase === 'miss' && this.t >= MISS) {
      if (this.lives > 0) this.watch()
      else this.over = 'lost'
    }
  }

  private fade() {
    this.sparks.update()
    for (let i = 0; i < 4; i++) this.glow[i] = Math.max(0, this.glow[i] - this.rate[i] * TICK)
    this.shake = Math.max(0, this.shake - 2.2 * TICK)
    this.flash = Math.max(0, this.flash - 3 * TICK)
    this.ring = Math.max(0, this.ring - 1.4 * TICK)
  }

  private watch() {
    this.phase = 'show'
    this.t = -LEAD
    this.shown = -1
    this.at = 0
    this.wrong = -1
  }

  /** Walking away must cost something, or the game waits forever */
  private patience() {
    return 4 + 0.6 * this.seq.length
  }

  private stepShow() {
    const gap = period(this.seq.length)
    const k = this.t < 0 ? -1 : Math.floor(this.t / gap)
    if (k !== this.shown && k >= 0 && k < this.seq.length) {
      this.shown = k
      this.light(this.seq[k], gap * 0.75)
    }
    if (this.t >= this.seq.length * gap) {
      this.phase = 'input'
      this.t = 0
    }
  }

  private light(pad: number, seconds: number) {
    this.glow[pad] = 1
    this.rate[pad] = 1 / seconds
    this.env.sfx(PADS[pad].sound)
  }

  /** One pad per step: two arrows in the same instant must not cost two lives */
  private stepInput({ pressed, pointer }: Input) {
    if (this.t >= this.patience()) return this.miss(-1)
    let pad = PADS.findIndex((p) => pressed.has(p.key))
    if (pad < 0 && pointer && pressed.has('a')) pad = padAt(pointer.x, pointer.y)
    if (pad < 0) return
    if (pad === this.seq[this.at]) this.hit(pad)
    else this.miss(pad)
  }

  private hit(pad: number) {
    this.light(pad, 0.22)
    this.sparks.burst(PADS[pad].x, PADS[pad].y, 8, pad, 90, this.env.random)
    this.t = 0
    this.at += 1
    if (this.at > this.best) {
      this.best = this.at
      this.score += 1
    }
    if (this.at < this.seq.length) return
    this.phase = 'clear'
    this.t = 0
    this.ring = 1
    // A breather every fifth round keeps a long run possible
    if (this.seq.length % 5 === 0) this.lives = Math.min(LIVES, this.lives + 1)
    this.env.sfx('chime')
    this.sparks.burst(CENTER.x, CENTER.y, 24, SPARK_WHITE, 140, this.env.random)
  }

  private miss(pad: number) {
    this.phase = 'miss'
    this.t = 0
    this.wrong = pad
    this.lives -= 1
    this.shake = 1
    this.flash = 1
    this.env.sfx('buzz')
  }

  private nextRound() {
    if (this.seq.length >= WIN_LENGTH) {
      this.over = 'won'
      return
    }
    this.seq.push(this.pick())
    this.best = 0
    this.watch()
  }

  draw(ctx: CanvasRenderingContext2D) {
    clear(ctx, INK.black)
    ctx.save()
    ctx.translate(Math.sin(this.clock * 90) * this.shake * 4, Math.cos(this.clock * 70) * this.shake * 3)
    this.drawPads(ctx)
    this.sparks.draw(ctx)
    ctx.restore()
    this.drawProgress(ctx)
    this.drawStrip(ctx)
    if (this.flash > 0) {
      ctx.globalAlpha = 0.28 * this.flash
      rect(ctx, 0, 0, FIELD.w, FIELD.h, INK.red)
      ctx.globalAlpha = 1
    }
  }

  private drawPads(ctx: CanvasRenderingContext2D) {
    // After a slip, the right pad pulses so the player learns it
    const hint = this.phase === 'miss' && this.t > 0.3 ? 0.5 + 0.5 * Math.sin((this.t - 0.3) * 14) : 0
    PADS.forEach((_, i) => drawPad(ctx, i, Math.max(this.glow[i], i === this.seq[this.at] ? hint : 0)))
    if (this.wrong >= 0) drawCross(ctx, this.wrong)
    disc(ctx, CENTER.x, CENTER.y, 22, INK.night)
    text(ctx, String(this.seq.length), CENTER.x, CENTER.y, INK.white, 18)
    if (this.ring > 0) {
      ctx.globalAlpha = this.ring
      ctx.strokeStyle = INK.white
      ctx.lineWidth = 3
      ctx.beginPath()
      ctx.arc(CENTER.x, CENTER.y, 22 + (1 - this.ring) * 80, 0, Math.PI * 2)
      ctx.stroke()
      ctx.globalAlpha = 1
    }
  }

  private drawProgress(ctx: CanvasRenderingContext2D) {
    const n = this.seq.length
    const left = CENTER.x - ((n - 1) * 12) / 2
    for (let i = 0; i < n; i++) {
      const done = this.phase === 'input' ? i < this.at : this.phase === 'clear'
      disc(ctx, left + i * 12, 234, 3.5, done ? INK.green : INK.slate)
    }
  }

  private drawStrip(ctx: CanvasRenderingContext2D) {
    rect(ctx, 0, 0, FIELD.w, 18, INK.night)
    text(ctx, `SCORE ${this.score}`, 6, 9, INK.white, 10, 'left')
    if (this.phase === 'input') {
      const left = Math.max(0, 1 - this.t / this.patience())
      rect(ctx, 0, 18, FIELD.w * left, 3, left < 0.3 ? INK.red : INK.green)
    }
    const [label, color] = this.status()
    text(ctx, label, CENTER.x, 9, color, 11)
    for (let i = 0; i < LIVES; i++) disc(ctx, 286 + i * 11, 9, 4, i < this.lives ? INK.red : INK.slate)
  }

  private status(): [string, string] {
    if (this.phase === 'input') return ['YOUR TURN', INK.green]
    if (this.phase === 'clear') return ['NICE!', INK.white]
    if (this.phase === 'miss') return ['OOPS', INK.red]
    return ['WATCH', INK.yellow]
  }
}

export const echo: GameDef = {
  id: 'echo',
  title: 'Echo',
  hint: 'arrows or click · repeat the lights',
  icon: (ctx) => {
    PADS.forEach((pad, i) => {
      const [x, y] = [[18, 1], [32, 13], [18, 25], [4, 13]][i]
      rect(ctx, x, y, 12, 10, pad.color)
    })
    disc(ctx, 24, 18, 3, INK.white)
  },
  create: (env) => new Echo(env),
}

export { Echo }

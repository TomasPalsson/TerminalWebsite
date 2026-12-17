import { INK, clamp, clear, rect, text } from './draw'
import { FIELD, TICK, type Game, type GameDef, type GameEnv, type Input } from './game'

const H = 14
const FLOOR = 214
const BASE_W = 130
const MAX_W = 140
const GROW = 6
/** A drop this close to dead centre snaps into place and costs nothing */
const TOL = 6
const WIDEN_AT = 3
const MIN_OVERLAP = 2
const DYING = 1
/** Seconds a block may slide before it lets go by itself, so walking away ends the game */
const IDLE_DROP = 7

type Block = { x: number; w: number }
type Cut = { x: number; w: number }
export type Landing = { x: number; w: number; perfect: boolean; cut: Cut | null }

/** Where a block dropped at (x, w) ends up on `top`; null when it hangs over nothing */
export function landing(top: Block, x: number, w: number, tol = TOL): Landing | null {
  const left = Math.max(top.x, x)
  const right = Math.min(top.x + top.w, x + w)
  if (right - left < MIN_OVERLAP) return null
  if (Math.abs(x - top.x) <= tol) return { x: top.x, w, perfect: true, cut: null }
  const cut = x < top.x ? { x, w: top.x - x } : { x: right, w: x + w - right }
  return { x: left, w: right - left, perfect: false, cut }
}

/** Seconds-per-sweep gets shorter with every block, down to a floor */
export const speedAt = (blocks: number) => Math.min(56 + blocks * 2.6, 195)

type Bit = { x: number; y: number; vx: number; vy: number; life: number; hue: number }
type Piece = { x: number; y: number; w: number; vx: number; vy: number; live: boolean; hue: number }

const hueOf = (i: number) => (200 + i * 13) % 360
const rowY = (i: number) => FLOOR - (i + 1) * H

function block(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, hue: number) {
  rect(ctx, x, y, w, h, `hsl(${hue} 65% 50%)`)
  rect(ctx, x, y, w, 2, `hsl(${hue} 75% 72%)`)
  rect(ctx, x, y + h - 2, w, 2, `hsl(${hue} 65% 34%)`)
}

export class Stack implements Game {
  score = 0
  over: Game['over'] = null
  private tower: Block[] = [{ x: (FIELD.w - BASE_W) / 2, w: BASE_W }]
  private mx = 0
  private w = BASE_W
  private dir = 1
  private streak = 0
  private cam = 0
  private time = 0
  private squash = 0
  private shake = 0
  private dying = 0
  private waited = 0
  private ring = { x: 0, y: 0, w: 0, t: 1 }
  private bits: Bit[] = Array.from({ length: 48 }, () => ({ x: 0, y: 0, vx: 0, vy: 0, life: 0, hue: 0 }))
  private pieces: Piece[] = Array.from({ length: 8 }, () => ({ x: 0, y: 0, w: 0, vx: 0, vy: 0, live: false, hue: 0 }))

  constructor(private env: GameEnv) {
    this.startRow()
  }

  /** Read-only view for tests: the sliding block and the one under it */
  get aim() {
    const top = this.tower[this.tower.length - 1]
    return { x: this.mx, w: this.w, topX: top.x, topW: top.w }
  }

  private get top() {
    return this.tower[this.tower.length - 1]
  }

  private startRow() {
    this.w = this.top.w
    // Sides alternate, so the slider is never already waiting where the last one landed
    this.dir = this.tower.length % 2 ? 1 : -1
    this.mx = this.dir > 0 ? 0 : FIELD.w - this.w
    this.waited = 0
  }

  step({ pressed }: Input) {
    this.time += TICK
    this.effects()
    if (this.dying > 0) {
      this.dying -= TICK
      if (this.dying <= 0) this.over = 'lost'
      return
    }
    this.slide()
    this.waited += TICK
    if (pressed.has('a') || pressed.has('down') || this.waited >= IDLE_DROP) this.drop()
  }

  private slide() {
    this.mx += this.dir * speedAt(this.score) * TICK
    const max = FIELD.w - this.w
    if (this.mx < 0 || this.mx > max) {
      this.mx = clamp(this.mx, 0, max)
      this.dir = -this.dir
    }
  }

  private drop() {
    const y = rowY(this.tower.length)
    const hue = hueOf(this.tower.length)
    const hit = landing(this.top, this.mx, this.w)
    if (!hit) return this.miss(y, hue)
    if (hit.cut) this.spill(hit.cut.x, y, hit.cut.w, hue)
    let { x, w } = hit
    if (hit.perfect) {
      this.streak += 1
      if (this.streak >= WIDEN_AT && w < MAX_W) {
        w = Math.min(MAX_W, w + GROW)
        x = clamp(x - (w - hit.w) / 2, 0, FIELD.w - w)
      }
      this.env.sfx('chime')
      this.ring = { x, y, w, t: 0 }
    } else {
      this.streak = 0
      this.env.sfx('click')
    }
    this.tower.push({ x, w })
    this.score += 1
    this.squash = 1
    this.shake = hit.perfect ? 1.2 : 2.5
    this.sparks(x + w / 2, y + H, hit.perfect ? 16 : 5, hit.perfect ? 50 : hue)
    this.startRow()
  }

  private miss(y: number, hue: number) {
    this.spill(this.mx, y, this.w, hue)
    this.streak = 0
    this.shake = 6
    this.dying = DYING
    this.env.sfx('buzz')
  }

  private spill(x: number, y: number, w: number, hue: number) {
    const p = this.pieces.find((q) => !q.live) ?? this.pieces[0]
    const side = x + w / 2 < this.top.x + this.top.w / 2 ? -1 : 1
    Object.assign(p, { x, y, w, vx: side * (30 + this.env.random() * 30), vy: -40, live: true, hue })
  }

  private sparks(x: number, y: number, n: number, hue: number) {
    let left = n
    for (const b of this.bits) {
      if (left === 0) break
      if (b.life > 0) continue
      left -= 1
      Object.assign(b, { x, y, vx: (this.env.random() - 0.5) * 150, vy: -30 - this.env.random() * 90, life: 0.5 + this.env.random() * 0.3, hue })
    }
  }

  private effects() {
    const target = Math.max(0, 108 - rowY(this.tower.length))
    this.cam += (target - this.cam) * Math.min(1, 7 * TICK)
    this.squash = Math.max(0, this.squash - TICK / 0.22)
    this.shake = Math.max(0, this.shake - TICK * 14)
    this.ring.t += TICK / 0.35
    for (const b of this.bits) {
      if (b.life <= 0) continue
      b.life -= TICK
      b.vy += 380 * TICK
      b.x += b.vx * TICK
      b.y += b.vy * TICK
    }
    for (const p of this.pieces) {
      if (!p.live) continue
      p.vy += 700 * TICK
      p.x += p.vx * TICK
      p.y += p.vy * TICK
      if (p.y > rowY(this.tower.length) + 400) p.live = false
    }
  }

  draw(ctx: CanvasRenderingContext2D) {
    clear(ctx, `hsl(${hueOf(this.score)} 40% 9%)`)
    this.stars(ctx)
    ctx.save()
    ctx.translate(Math.sin(this.time * 90) * this.shake, Math.cos(this.time * 70) * this.shake)
    this.drawTower(ctx)
    if (this.dying <= 0) this.drawSlider(ctx)
    this.drawEffects(ctx)
    ctx.restore()
    this.hud(ctx)
  }

  private stars(ctx: CanvasRenderingContext2D) {
    for (let i = 0; i < 18; i++) {
      const y = (i * 53 + this.cam * 0.25) % FIELD.h
      rect(ctx, (i * 97) % FIELD.w, y, 2, 2, 'rgba(230,247,251,0.25)')
    }
  }

  private drawTower(ctx: CanvasRenderingContext2D) {
    rect(ctx, 0, FLOOR + this.cam, FIELD.w, FIELD.h, INK.black)
    this.tower.forEach((b, i) => {
      const y = rowY(i) + this.cam
      if (y < -H || y > FIELD.h) return
      const squashed = i === this.tower.length - 1 && i > 0 ? this.squash : 0
      block(ctx, b.x - squashed * 2, y + squashed * 4, b.w + squashed * 4, H - squashed * 4, hueOf(i))
    })
  }

  private drawSlider(ctx: CanvasRenderingContext2D) {
    const y = rowY(this.tower.length) + this.cam
    const top = this.top
    // Faint rails from the tower's edges up through the slider: the thing to line up with
    rect(ctx, top.x, y - 50, 1, 50, 'rgba(230,247,251,0.45)')
    rect(ctx, top.x + top.w - 1, y - 50, 1, 50, 'rgba(230,247,251,0.45)')
    block(ctx, this.mx, y, this.w, H, hueOf(this.tower.length))
    ctx.strokeStyle = INK.white
    ctx.lineWidth = 1
    ctx.strokeRect(this.mx + 0.5, y + 0.5, this.w - 1, H - 1)
    if (this.score === 0) text(ctx, 'A / CLICK: DROP', FIELD.w / 2, y - 24, INK.white, 10)
  }

  private drawEffects(ctx: CanvasRenderingContext2D) {
    for (const p of this.pieces) if (p.live) block(ctx, p.x, p.y + this.cam, p.w, H, p.hue)
    for (const b of this.bits) {
      if (b.life > 0) rect(ctx, b.x, b.y + this.cam, 2, 2, b.hue === 50 ? INK.yellow : `hsl(${b.hue} 80% 70%)`)
    }
    if (this.ring.t < 1) {
      const grow = this.ring.t * 8
      ctx.strokeStyle = `rgba(255,255,255,${1 - this.ring.t})`
      ctx.lineWidth = 2
      ctx.strokeRect(this.ring.x - grow, this.ring.y + this.cam - grow, this.ring.w + grow * 2, H + grow * 2)
    }
  }

  private hud(ctx: CanvasRenderingContext2D) {
    rect(ctx, 0, 0, FIELD.w, 14, 'rgba(5,8,11,0.7)')
    text(ctx, `BLOCKS ${this.score}`, 6, 7, INK.white, 10, 'left')
    if (this.streak >= 2) text(ctx, `PERFECT x${this.streak}`, FIELD.w - 6, 7, INK.yellow, 10, 'right')
  }
}

export const stack: GameDef = {
  id: 'stack',
  title: 'Stack',
  hint: 'a / click · drop the block, line it up',
  icon: (ctx) => {
    ;[[10, 28, 28, 190], [8, 22, 28, 150], [12, 16, 28, 50], [9, 10, 28, 330]].forEach(([x, y, w, hue]) => block(ctx, x, y, w, 6, hue))
    rect(ctx, 38, 14, 6, 5, `hsl(270 65% 50%)`)
    rect(ctx, 40, 24, 4, 4, `hsl(270 65% 50%)`)
    rect(ctx, 4, 34, 40, 2, INK.slate)
  },
  create: (env) => new Stack(env),
}

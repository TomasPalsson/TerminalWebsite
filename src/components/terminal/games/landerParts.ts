import { INK, disc, line, rect, text } from './draw'
import { FIELD } from './game'

/** Terrain is a polyline with a point every STEP units */
export const STEP = 8
export const POINTS = FIELD.w / STEP + 1

/** What a soft landing means, in the numbers the strip shows */
export const LIMITS = { vy: 30, vx: 18, deg: 15 } as const

export type Pad = { x0: number; x1: number; y: number; mult: number }
export type Terrain = { ys: number[]; pads: Pad[] }

const PAD_COLORS: Record<number, string> = { 1: INK.green, 2: INK.yellow, 3: INK.orange }

/** Narrower with every level, never narrower than the craft can reasonably hit */
export function padWidth(mult: number, level: number): number {
  const base = [0, 56, 40, 24][mult]
  const floor = [0, 40, 32, 24][mult]
  return Math.round(Math.max(floor, base - level * 3) / STEP) * STEP
}

export function makeTerrain(level: number, random: () => number): Terrain {
  const ys: number[] = []
  const rough = 26 + Math.min(level, 8) * 4
  let h = 185
  for (let i = 0; i < POINTS; i++) {
    h += (random() - 0.5) * rough - (random() < 0.1 ? 22 : 0)
    // Bounce off the limits instead of sticking to them
    if (h < 120 || h > 224) h = Math.min(224, Math.max(120, 172 + (172 - h) * 0.5))
    ys.push(h)
  }
  const mults = level < 1 ? [1, 2] : [1, 2, 3]
  for (let i = mults.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1))
    ;[mults[i], mults[j]] = [mults[j], mults[i]]
  }
  const seg = Math.floor((POINTS - 2) / mults.length)
  const pads = mults.map((mult, i) => {
    const span = padWidth(mult, level) / STEP
    const lo = 1 + i * seg
    const start = lo + Math.floor(random() * (seg - span))
    const y = Math.min(214, Math.max(150, ys[start]))
    for (let j = 0; j <= span; j++) ys[start + j] = y
    return { x0: start * STEP, x1: (start + span) * STEP, y, mult }
  })
  return { ys, pads }
}

export function heightAt(ys: readonly number[], x: number): number {
  const i = Math.min(POINTS - 2, Math.max(0, Math.floor(x / STEP)))
  const f = Math.min(1, Math.max(0, (x - i * STEP) / STEP))
  return ys[i] * (1 - f) + ys[i + 1] * f
}

export type Touch = { vx: number; vy: number; angle: number; feetOnPad: number }

/** Null for a soft landing, else why not; compared as shown on the strip so the number never contradicts the verdict */
export function judgeLanding({ vx, vy, angle, feetOnPad }: Touch): string | null {
  const [sy, sx, deg] = [Math.round(vy), Math.round(Math.abs(vx)), Math.round(Math.abs(angle) * 180 / Math.PI)]
  if (feetOnPad === 1) return 'HALF OFF THE PAD'
  if (feetOnPad === 0) return 'MISSED THE PAD'
  if (sy > LIMITS.vy) return `TOO FAST ${sy} > ${LIMITS.vy}`
  if (deg > LIMITS.deg) return `TOO TILTED ${deg} > ${LIMITS.deg}`
  if (sx > LIMITS.vx) return `TOO MUCH DRIFT ${sx} > ${LIMITS.vx}`
  return null
}

/** A fixed pool of specks; nothing is allocated while playing */
export class Sparks {
  private x = new Float32Array(160)
  private y = new Float32Array(160)
  private vx = new Float32Array(160)
  private vy = new Float32Array(160)
  private life = new Float32Array(160)
  private span = new Float32Array(160)
  private tint = new Uint8Array(160)
  private next = 0
  private static colors = [INK.white, INK.yellow, INK.orange, INK.red, INK.grey]

  emit(x: number, y: number, vx: number, vy: number, life: number, tint: number) {
    const i = this.next
    this.next = (this.next + 1) % this.life.length
    this.x[i] = x
    this.y[i] = y
    this.vx[i] = vx
    this.vy[i] = vy
    this.life[i] = life
    this.span[i] = life
    this.tint[i] = tint
  }

  update(dt: number) {
    for (let i = 0; i < this.life.length; i++) {
      if (this.life[i] <= 0) continue
      this.life[i] -= dt
      this.vy[i] += 40 * dt
      this.x[i] += this.vx[i] * dt
      this.y[i] += this.vy[i] * dt
    }
  }

  draw(ctx: CanvasRenderingContext2D) {
    for (let i = 0; i < this.life.length; i++) {
      if (this.life[i] <= 0) continue
      ctx.globalAlpha = Math.min(1, (this.life[i] / this.span[i]) * 1.5)
      rect(ctx, this.x[i] - 1, this.y[i] - 1, 2, 2, Sparks.colors[this.tint[i]])
    }
    ctx.globalAlpha = 1
  }
}

export function drawTerrain(ctx: CanvasRenderingContext2D, { ys, pads }: Terrain) {
  ctx.fillStyle = '#15303c'
  ctx.beginPath()
  ctx.moveTo(0, FIELD.h)
  ys.forEach((y, i) => ctx.lineTo(i * STEP, y))
  ctx.lineTo(FIELD.w, FIELD.h)
  ctx.closePath()
  ctx.fill()
  ctx.strokeStyle = INK.grey
  ctx.lineWidth = 1.5
  ctx.beginPath()
  ys.forEach((y, i) => (i ? ctx.lineTo(i * STEP, y) : ctx.moveTo(0, y)))
  ctx.stroke()
  pads.forEach((p) => {
    const color = PAD_COLORS[p.mult]
    rect(ctx, p.x0, p.y - 1, p.x1 - p.x0, 4, color)
    rect(ctx, p.x0, p.y - 5, 2, 5, color)
    rect(ctx, p.x1 - 2, p.y - 5, 2, 5, color)
    text(ctx, `x${p.mult}`, (p.x0 + p.x1) / 2, p.y - 9, color, 10)
  })
}

/** The craft at the origin, nose up; the caller moves and turns the canvas */
export function drawShip(ctx: CanvasRenderingContext2D, flame: number) {
  if (flame > 0) {
    ctx.fillStyle = flame > 0.5 ? INK.yellow : INK.orange
    ctx.beginPath()
    ctx.moveTo(-3, 3)
    ctx.lineTo(3, 3)
    ctx.lineTo(0, 6 + flame * 9)
    ctx.closePath()
    ctx.fill()
  }
  line(ctx, -4, 1, -7, 7, INK.grey, 1.5)
  line(ctx, 4, 1, 7, 7, INK.grey, 1.5)
  line(ctx, -9, 7, -5, 7, INK.white, 1.5)
  line(ctx, 5, 7, 9, 7, INK.white, 1.5)
  rect(ctx, -5, -4, 10, 7, INK.white)
  rect(ctx, -5, 1, 10, 2, INK.grey)
  disc(ctx, 0, -5, 4, INK.blue)
}

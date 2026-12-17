import { INK, line } from './draw'
import { FIELD } from './game'

/** Thin score strip along the top; play happens below it so nothing is hidden */
export const TOP = 14
const PLAY_H = FIELD.h - TOP

export type Size = 1 | 2 | 3
export const RADIUS: Record<Size, number> = { 1: 6, 2: 11, 3: 20 }
export const POINTS: Record<Size, number> = { 1: 100, 2: 50, 3: 20 }

export type Rock = { x: number; y: number; vx: number; vy: number; size: Size; angle: number; spin: number; shape: number[] }

export const wrapX = (x: number) => ((x % FIELD.w) + FIELD.w) % FIELD.w
export const wrapY = (y: number) => TOP + ((((y - TOP) % PLAY_H) + PLAY_H) % PLAY_H)

/** Shortest distance across the wrapped edges: a rock at the right edge is next to a ship at the left */
export function wrapDist(ax: number, ay: number, bx: number, by: number) {
  let dx = Math.abs(ax - bx)
  let dy = Math.abs(ay - by)
  if (dx > FIELD.w / 2) dx = FIELD.w - dx
  if (dy > PLAY_H / 2) dy = PLAY_H - dy
  return Math.hypot(dx, dy)
}

export function makeRock(random: () => number, x: number, y: number, size: Size, speed: number, heading = random() * Math.PI * 2): Rock {
  const shape = Array.from({ length: 11 }, () => 0.72 + random() * 0.45)
  return { x, y, vx: Math.cos(heading) * speed, vy: Math.sin(heading) * speed, size, angle: random() * 6, spin: (random() - 0.5) * 1.6, shape }
}

/** Rocks in a wave: a few big ones, more each wave, capped so the screen stays readable */
export const waveCount = (wave: number) => Math.min(9, 3 + wave)
/** Drift speed in units/s for a wave; faster every wave */
export const waveSpeed = (wave: number) => Math.min(62, 20 + wave * 5)

/** Fixed pool of sparks, so a big explosion allocates nothing */
export class Sparks {
  private x = new Float32Array(200)
  private y = new Float32Array(200)
  private vx = new Float32Array(200)
  private vy = new Float32Array(200)
  private life = new Float32Array(200)
  private color: string[] = Array.from({ length: 200 }, () => INK.white)
  private next = 0

  burst(random: () => number, x: number, y: number, count: number, speed: number, life: number, color: string) {
    for (let n = 0; n < count; n++) {
      const i = this.next
      this.next = (this.next + 1) % this.life.length
      const a = random() * Math.PI * 2
      const s = speed * (0.3 + random() * 0.7)
      this.x[i] = x
      this.y[i] = y
      this.vx[i] = Math.cos(a) * s
      this.vy[i] = Math.sin(a) * s
      this.life[i] = life * (0.5 + random() * 0.5)
      this.color[i] = color
    }
  }

  step(dt: number) {
    for (let i = 0; i < this.life.length; i++) {
      if (this.life[i] <= 0) continue
      this.life[i] -= dt
      this.x[i] += this.vx[i] * dt
      this.y[i] += this.vy[i] * dt
      this.vx[i] *= 0.985
      this.vy[i] *= 0.985
    }
  }

  draw(ctx: CanvasRenderingContext2D) {
    for (let i = 0; i < this.life.length; i++) {
      if (this.life[i] <= 0) continue
      ctx.fillStyle = this.color[i]
      ctx.globalAlpha = Math.min(1, this.life[i] * 3)
      ctx.fillRect(this.x[i] - 1, this.y[i] - 1, 2, 2)
    }
    ctx.globalAlpha = 1
  }
}

/** Runs `paint` at every wrapped copy of a shape that pokes over an edge, so it slides through instead of popping */
export function wrapped(x: number, y: number, r: number, paint: (x: number, y: number) => void) {
  const xs = [x, x < r ? x + FIELD.w : x > FIELD.w - r ? x - FIELD.w : null]
  const ys = [y, y < TOP + r ? y + PLAY_H : y > FIELD.h - r ? y - PLAY_H : null]
  for (const px of xs) for (const py of ys) if (px !== null && py !== null) paint(px, py)
}

export function drawRock(ctx: CanvasRenderingContext2D, rock: Rock) {
  const r = RADIUS[rock.size]
  const n = rock.shape.length
  wrapped(rock.x, rock.y, r * 1.2, (px, py) => {
    ctx.beginPath()
    for (let i = 0; i <= n; i++) {
      const a = rock.angle + (i / n) * Math.PI * 2
      const d = r * rock.shape[i % n]
      if (i === 0) ctx.moveTo(px + Math.cos(a) * d, py + Math.sin(a) * d)
      else ctx.lineTo(px + Math.cos(a) * d, py + Math.sin(a) * d)
    }
    ctx.strokeStyle = rock.size === 3 ? INK.white : rock.size === 2 ? INK.grey : INK.orange
    ctx.lineWidth = 1.6
    ctx.stroke()
  })
}

/** The ship's outline: nose, two tail fins and a notch, pointing along `angle` */
export function drawShip(ctx: CanvasRenderingContext2D, x: number, y: number, angle: number, size: number, color: string, flame = 0) {
  const pt = (a: number, d: number): [number, number] => [x + Math.cos(angle + a) * d * size, y + Math.sin(angle + a) * d * size]
  const [nose, left, notch, right] = [pt(0, 1), pt(2.5, 1), pt(Math.PI, 0.55), pt(-2.5, 1)]
  ctx.beginPath()
  ctx.moveTo(...nose)
  ctx.lineTo(...left)
  ctx.lineTo(...notch)
  ctx.lineTo(...right)
  ctx.closePath()
  ctx.strokeStyle = color
  ctx.lineWidth = 1.6
  ctx.stroke()
  if (flame > 0) {
    const [tip] = [pt(Math.PI, 0.55 + flame)]
    line(ctx, ...pt(Math.PI - 0.35, 0.7), ...tip, INK.orange, 2)
    line(ctx, ...pt(Math.PI + 0.35, 0.7), ...tip, INK.yellow, 2)
  }
}

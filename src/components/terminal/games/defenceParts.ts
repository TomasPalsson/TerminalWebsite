import { INK, clamp, disc, line, rect, text } from './draw'
import { FIELD } from './game'

export const GROUND_Y = 216
export const TOP_Y = 15
export const BASE = { x: 160, y: GROUND_Y - 6 }
export const TOWN_X = [28, 64, 100, 220, 256, 292] as const

/** Pool entries are reused, so a long game allocates nothing per step */
export type Warhead = { alive: boolean; x0: number; y0: number; x1: number; y1: number; x: number; y: number; t: number; dur: number; town: number; splitAt: number }
export type Shot = { alive: boolean; x0: number; y0: number; x1: number; y1: number; x: number; y: number; t: number; dur: number }
export type Blast = { alive: boolean; x: number; y: number; age: number; max: number; chain: number }
export type Spark = { alive: boolean; x: number; y: number; vx: number; vy: number; life: number; color: string }
export type Pop = { alive: boolean; x: number; y: number; age: number; value: number }

export const pool = <T>(size: number, make: () => T): T[] => Array.from({ length: size }, make)
export const free = <T extends { alive: boolean }>(items: T[]): T | undefined => items.find((i) => !i.alive)

export const BLAST = { grow: 0.4, hold: 0.3, shrink: 0.55 }
export const BLAST_TIME = BLAST.grow + BLAST.hold + BLAST.shrink

/** Radius of a blast of full size `max` after `age` seconds: swells, lingers, then fades away */
export function blastRadius(age: number, max: number) {
  if (age < BLAST.grow) return max * Math.sqrt(age / BLAST.grow)
  if (age < BLAST.grow + BLAST.hold) return max
  return max * Math.max(0, 1 - (age - BLAST.grow - BLAST.hold) / BLAST.shrink)
}

/** Every blast in a chain is worth more than the last */
export const chainPoints = (level: number) => 25 * level

/** What wave `n` throws at the towns, and how many interceptors the player gets for it */
export function wavePlan(n: number) {
  const count = Math.min(30, 6 + 2 * (n - 1))
  return {
    count,
    speed: Math.min(60, 20 + 3.5 * (n - 1)),
    gap: Math.max(0.45, 2.2 - 0.16 * (n - 1)),
    split: n < 3 ? 0 : Math.min(0.5, 0.15 + 0.05 * (n - 3)),
    ammo: Math.round(count * 0.8) + 5,
  }
}

function drawGround(ctx: CanvasRenderingContext2D) {
  rect(ctx, 0, GROUND_Y, FIELD.w, FIELD.h - GROUND_Y, '#1c2f26')
  rect(ctx, 0, GROUND_Y, FIELD.w, 2, INK.green)
  for (let x = 4; x < FIELD.w; x += 22) rect(ctx, x, GROUND_Y + 8 + ((x / 22) % 3) * 5, 8, 2, '#274238')
}

function drawTown(ctx: CanvasRenderingContext2D, x: number, alive: boolean, flash: boolean) {
  const base = GROUND_Y
  if (!alive) {
    rect(ctx, x - 9, base - 3, 7, 3, INK.slate)
    rect(ctx, x - 1, base - 5, 6, 5, INK.grey)
    rect(ctx, x + 4, base - 2, 5, 2, INK.slate)
    return
  }
  const wall = flash ? INK.white : INK.blue
  rect(ctx, x - 10, base - 9, 7, 9, wall)
  rect(ctx, x - 3, base - 15, 7, 15, flash ? INK.white : '#6cbcff')
  rect(ctx, x + 4, base - 7, 7, 7, wall)
  rect(ctx, x - 1, base - 12, 2, 2, INK.yellow)
  rect(ctx, x - 8, base - 6, 2, 2, INK.yellow)
  rect(ctx, x + 6, base - 4, 2, 2, INK.yellow)
}

function drawBase(ctx: CanvasRenderingContext2D, ammo: number, flash: number) {
  const { x } = BASE
  rect(ctx, x - 14, GROUND_Y - 6, 28, 6, flash > 0 ? INK.white : INK.grey)
  rect(ctx, x - 8, GROUND_Y - 10, 16, 4, INK.slate)
  // One pip per interceptor left, two rows, so the count reads at a glance
  for (let i = 0; i < Math.min(ammo, 30); i++) rect(ctx, x - 21 + (i % 15) * 3, GROUND_Y + 12 + Math.floor(i / 15) * 5, 2, 4, ammo <= 3 ? INK.red : INK.yellow)
}

export function drawWorld(ctx: CanvasRenderingContext2D, towns: readonly { alive: boolean; flash: number }[], ammo: number, baseFlash: number) {
  drawGround(ctx)
  towns.forEach((t, i) => drawTown(ctx, TOWN_X[i], t.alive, t.flash > 0))
  drawBase(ctx, ammo, baseFlash)
}

export function drawWarhead(ctx: CanvasRenderingContext2D, w: Warhead) {
  line(ctx, w.x0, w.y0, w.x, w.y, '#b8403c', 1)
  disc(ctx, w.x, w.y, 3, INK.white)
  disc(ctx, w.x, w.y, 1.7, INK.red)
}

export function drawShot(ctx: CanvasRenderingContext2D, s: Shot) {
  line(ctx, s.x0, s.y0, s.x, s.y, '#3d86c8', 1)
  disc(ctx, s.x, s.y, 1.8, INK.green)
}

export function drawBlast(ctx: CanvasRenderingContext2D, b: Blast) {
  const r = blastRadius(b.age, b.max)
  if (r <= 0) return
  disc(ctx, b.x, b.y, r, b.chain > 0 ? INK.pink : INK.orange)
  disc(ctx, b.x, b.y, r * 0.7, INK.yellow)
  disc(ctx, b.x, b.y, r * 0.35, INK.white)
}

export function drawCrosshair(ctx: CanvasRenderingContext2D, x: number, y: number, kick: number) {
  const gap = 4 + kick * 5
  const arm = 6
  const c = kick > 0.3 ? INK.white : INK.green
  line(ctx, x - gap - arm, y, x - gap, y, c, 1.5)
  line(ctx, x + gap, y, x + gap + arm, y, c, 1.5)
  line(ctx, x, y - gap - arm, x, y - gap, c, 1.5)
  line(ctx, x, y + gap, x, y + gap + arm, c, 1.5)
  rect(ctx, x - 0.5, y - 0.5, 1.5, 1.5, c)
}

/** Thin strip across the top: the score, the wave, and the aim point is never under it */
export function drawStrip(ctx: CanvasRenderingContext2D, score: number, wave: number, towns: number) {
  rect(ctx, 0, 0, FIELD.w, TOP_Y - 1, INK.black)
  text(ctx, String(score), 6, 7, INK.white, 10, 'left')
  text(ctx, `WAVE ${wave}`, FIELD.w / 2, 7, INK.green, 10)
  text(ctx, `TOWNS ${towns}`, FIELD.w - 6, 7, towns <= 2 ? INK.red : INK.blue, 10, 'right')
}

export function drawBanner(ctx: CanvasRenderingContext2D, message: string, age: number) {
  const a = clamp(Math.min(age * 6, 1), 0, 1)
  ctx.globalAlpha = a
  rect(ctx, 80, 92, 160, 26, INK.black)
  text(ctx, message, 160, 105, INK.yellow, 14)
  ctx.globalAlpha = 1
}

export function drawPop(ctx: CanvasRenderingContext2D, p: Pop) {
  ctx.globalAlpha = clamp(1.4 - p.age, 0, 1)
  text(ctx, `+${p.value}`, p.x, p.y - p.age * 14, INK.yellow, 10)
  ctx.globalAlpha = 1
}

export function drawSpark(ctx: CanvasRenderingContext2D, s: Spark) {
  rect(ctx, s.x, s.y, 1.6, 1.6, s.color)
}

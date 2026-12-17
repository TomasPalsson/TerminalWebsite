import { INK, clamp, disc, line, rect, text } from './draw'
import { FIELD } from './game'

/** Where the sea begins: everything above is sky and the strip */
export const SURF = 48
export const POINTS = [1, 3, 10] as const
/** How far from its middle a fish is caught, per kind (herring, cod, gold) */
export const REACH = [8, 10, 9] as const
export const PLAY_TIME = 90
export const MAX_LOAD = 10

export type Phase = 'ready' | 'sink' | 'reel' | 'end'
export type Fish = { x: number; y: number; base: number; vx: number; kind: number; live: boolean; wait: number; phase: number }
export type Jelly = { x: number; y: number; base: number; vx: number; phase: number }
export type Spark = { x: number; y: number; vx: number; vy: number; g: number; life: number; max: number; size: number; color: string }
export type Pop = { x: number; y: number; life: number; text: string; color: string }

/** What the picture needs to know; the game class fills it in */
export interface Scene {
  readonly t: number
  readonly phase: Phase
  readonly x: number
  readonly depth: number
  readonly line: number
  readonly cap: number
  readonly level: number
  readonly score: number
  readonly left: number
  readonly loaded: number
  readonly load: ArrayLike<number>
  readonly fish: readonly Fish[]
  readonly jellies: readonly Jelly[]
  readonly jellyN: number
  readonly sparks: readonly Spark[]
  readonly pops: readonly Pop[]
  readonly shake: number
  readonly invul: number
  readonly fullT: number
  readonly casts: number
  readonly endT: number
}

const lerp = (a: number, b: number, k: number) => a + (b - a) * k
const hex = (n: number) => Math.round(n).toString(16).padStart(2, '0')
const mix = (a: [number, number, number], b: [number, number, number], k: number) => `#${hex(lerp(a[0], b[0], k))}${hex(lerp(a[1], b[1], k))}${hex(lerp(a[2], b[2], k))}`
const BANDS = Array.from({ length: 10 }, (_, i) => mix([30, 118, 148], [4, 20, 40], i / 9))
const BAND_H = (FIELD.h - SURF) / BANDS.length

function path(ctx: CanvasRenderingContext2D, points: readonly (readonly [number, number])[], color: string) {
  ctx.fillStyle = color
  ctx.beginPath()
  points.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)))
  ctx.closePath()
  ctx.fill()
}

function drawWater(ctx: CanvasRenderingContext2D, s: Scene) {
  rect(ctx, -12, -12, FIELD.w + 24, SURF + 12, '#243a5c')
  rect(ctx, -12, SURF - 16, FIELD.w + 24, 16, '#6a4a6a')
  disc(ctx, 262, SURF - 4, 13, INK.orange)
  BANDS.forEach((c, i) => rect(ctx, -12, SURF + i * BAND_H, FIELD.w + 24, BAND_H + 1, c))
  ctx.globalAlpha = 0.07
  for (let i = 0; i < 5; i++) {
    const x0 = 20 + i * 68 + Math.sin(s.t * 0.5 + i * 1.7) * 16
    path(ctx, [[x0, SURF], [x0 + 22, SURF], [x0 + 96, FIELD.h], [x0 + 52, FIELD.h]], '#bff3ff')
  }
  ctx.globalAlpha = 0.2
  rect(ctx, -12, SURF + s.line + 4, FIELD.w + 24, FIELD.h, INK.black)
  ctx.globalAlpha = 1
  // Ticks at both edges mark how deep the line reaches
  rect(ctx, 0, SURF + s.line, 8, 1, INK.yellow)
  rect(ctx, FIELD.w - 8, SURF + s.line, 8, 1, INK.yellow)
  for (let i = 0; i < 22; i++) {
    const y = SURF + 8 + ((((i * 29 - s.t * (5 + (i % 4) * 3)) % (FIELD.h - SURF - 8)) + (FIELD.h - SURF - 8)) % (FIELD.h - SURF - 8))
    rect(ctx, (i * 47.3 + Math.sin(s.t * 0.4 + i) * 8 + FIELD.w) % FIELD.w, y, 1.5, 1.5, '#7fcfe0')
  }
  ctx.strokeStyle = '#a8ecf6'
  ctx.lineWidth = 1.5
  ctx.beginPath()
  for (let x = -12; x <= FIELD.w + 12; x += 12) ctx.lineTo(x, SURF + Math.sin(s.t * 3 + x * 0.12) * 1.5)
  ctx.stroke()
}

function drawSeabed(ctx: CanvasRenderingContext2D, t: number) {
  path(ctx, [[-12, 236], [60, 231], [140, 234], [230, 230], [FIELD.w + 12, 235], [FIELD.w + 12, FIELD.h + 12], [-12, FIELD.h + 12]], '#3a3a3a')
  for (let i = 0; i < 6; i++) {
    const x = 20 + i * 56
    const sway = Math.sin(t * 1.5 + i * 2) * 3
    line(ctx, x, 234, x + sway, 222 - (i % 3) * 3, '#1f7a4a', 2)
  }
}

function drawJelly(ctx: CanvasRenderingContext2D, j: Jelly, t: number) {
  const pulse = 1 + Math.sin(j.phase * 2) * 0.14
  ctx.globalAlpha = 0.18
  disc(ctx, j.x, j.y, 13, INK.purple)
  ctx.globalAlpha = 1
  for (let k = -1; k <= 2; k++) {
    const x = j.x + (k - 0.5) * 3.4
    line(ctx, x, j.y + 2, x + Math.sin(t * 4 + k + j.x) * 2, j.y + 10 + (k & 1) * 3, INK.pink, 1)
  }
  ctx.fillStyle = INK.pink
  ctx.beginPath()
  ctx.ellipse(j.x, j.y + 2, 7 * pulse, 7 / pulse, 0, Math.PI, Math.PI * 2)
  ctx.fill()
  rect(ctx, j.x - 7 * pulse, j.y + 1.5, 14 * pulse, 2, '#ffb3dc')
  rect(ctx, j.x - 3, j.y - 2, 1.5, 2, INK.black)
  rect(ctx, j.x + 1.5, j.y - 2, 1.5, 2, INK.black)
}

const SIZES = [[6, 2.6], [8.5, 4], [7, 3.4]] as const

/** A side-on fish facing `dir` */
export function drawFish(ctx: CanvasRenderingContext2D, x: number, y: number, dir: number, kind: number, t: number) {
  const [rx, ry] = SIZES[kind]
  const body = [INK.white, '#c9a266', INK.yellow][kind]
  if (kind === 2) {
    ctx.globalAlpha = 0.25
    disc(ctx, x, y, 11, INK.yellow)
    ctx.globalAlpha = 1
  }
  const wig = Math.sin(t * 14 + x) * 1.6
  path(ctx, [[x - dir * (rx - 1), y], [x - dir * (rx + 4), y - 3 + wig], [x - dir * (rx + 4), y + 3 + wig]], body)
  ctx.fillStyle = body
  ctx.beginPath()
  ctx.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2)
  ctx.fill()
  ctx.fillStyle = kind === 0 ? '#5f8fb0' : kind === 1 ? '#7a5a2e' : INK.orange
  ctx.fillRect(x - rx + 2, y - ry * 0.7, rx * 2 - 4, ry * 0.5)
  rect(ctx, x + dir * (rx - 3) - 0.75, y - 1.2, 1.5, 1.5, INK.black)
  if (kind === 2 && Math.sin(t * 9 + x) > 0.6) rect(ctx, x - 1, y - 9, 2, 6, INK.white)
}

function drawRig(ctx: CanvasRenderingContext2D, s: Scene) {
  const by = SURF - 8 + Math.sin(s.t * 3) * 1.2
  const bx = s.x - 10
  path(ctx, [[bx - 14, by], [bx + 14, by], [bx + 10, by + 8], [bx - 10, by + 8]], INK.brown)
  rect(ctx, bx - 12, by + 1, 24, 2, INK.white)
  rect(ctx, bx - 8, by - 8, 9, 8, INK.white)
  rect(ctx, bx - 6, by - 6, 3, 3, INK.blue)
  line(ctx, bx + 6, by - 1, s.x, by - 10, INK.grey, 1.5)
  const hy = SURF + s.depth
  line(ctx, s.x, by - 10, s.x, hy, '#dff6fb', 1)
  const hurt = s.invul > 0 && Math.floor(s.t * 20) % 2 === 0
  if (s.phase === 'reel') {
    ctx.strokeStyle = s.loaded >= s.cap ? INK.red : INK.green
    ctx.globalAlpha = s.fullT > 0 ? 0.9 : 0.4
    ctx.lineWidth = 1.5
    ctx.beginPath()
    ctx.arc(s.x, hy, 10, 0, Math.PI * 2)
    ctx.stroke()
    ctx.globalAlpha = 1
  }
  disc(ctx, s.x, hy, 3.5, hurt ? INK.red : INK.white)
  disc(ctx, s.x, hy, 1.5, INK.black)
  for (let i = 0; i < s.loaded; i++) drawFish(ctx, s.x + ((i & 1) * 2 - 1) * 6, hy - 8 - Math.floor(i / 2) * 5, 1 - (i & 1) * 2, s.load[i], s.t)
}

function drawStrip(ctx: CanvasRenderingContext2D, s: Scene) {
  ctx.globalAlpha = 0.85
  rect(ctx, 0, 0, FIELD.w, 14, INK.black)
  ctx.globalAlpha = 1
  text(ctx, `SCORE ${s.score}`, 5, 7.5, INK.white, 10, 'left')
  text(ctx, `LINE ${s.level + 1}`, 104, 7.5, INK.blue, 10, 'left')
  text(ctx, `CATCH ${s.loaded}/${s.cap}`, 160, 7.5, s.loaded >= s.cap ? INK.red : INK.yellow, 10, 'left')
  const secs = Math.ceil(Math.max(0, s.left))
  const urgent = secs <= 10
  text(ctx, `${Math.floor(secs / 60)}:${String(secs % 60).padStart(2, '0')}`, FIELD.w - 5, 7.5, urgent ? INK.red : INK.white, 10, 'right')
  rect(ctx, 0, 14, (FIELD.w * Math.max(0, s.left)) / PLAY_TIME, 1.5, urgent ? INK.red : INK.green)
}

const HINTS: Record<Phase, string> = { ready: 'PRESS A TO DROP THE HOOK', sink: 'ARROWS STEER  A REELS IN', reel: 'CATCH FISH ON THE WAY UP', end: '' }

export function drawScene(ctx: CanvasRenderingContext2D, s: Scene) {
  ctx.save()
  if (s.shake > 0) ctx.translate(Math.sin(s.t * 97) * s.shake * 9, Math.cos(s.t * 83) * s.shake * 9)
  drawWater(ctx, s)
  drawSeabed(ctx, s.t)
  for (let i = 0; i < s.jellyN; i++) drawJelly(ctx, s.jellies[i], s.t)
  s.fish.forEach((f) => f.live && drawFish(ctx, f.x, f.y, f.vx > 0 ? 1 : -1, f.kind, s.t))
  drawRig(ctx, s)
  s.sparks.forEach((p) => {
    if (p.life <= 0) return
    ctx.globalAlpha = clamp(p.life / p.max, 0, 1)
    rect(ctx, p.x - p.size / 2, p.y - p.size / 2, p.size, p.size, p.color)
  })
  ctx.globalAlpha = 1
  s.pops.forEach((p) => {
    if (p.life <= 0) return
    ctx.globalAlpha = clamp(p.life * 2, 0, 1)
    text(ctx, p.text, clamp(p.x, 24, FIELD.w - 24), p.y, p.color, 10)
  })
  ctx.globalAlpha = 1
  ctx.restore()
  drawStrip(ctx, s)
  if ((s.casts < 3 || s.phase === 'ready') && HINTS[s.phase]) text(ctx, HINTS[s.phase], FIELD.w / 2, 22, INK.white, 10)
  if (s.phase === 'end') {
    ctx.globalAlpha = Math.min(0.5, s.endT * 0.4)
    rect(ctx, 0, 0, FIELD.w, FIELD.h, INK.black)
    ctx.globalAlpha = 1
  }
}

export function drawIcon(ctx: CanvasRenderingContext2D) {
  rect(ctx, 0, 0, 48, 36, '#1e7694')
  rect(ctx, 0, 0, 48, 9, '#243a5c')
  rect(ctx, 0, 9, 48, 1, '#a8ecf6')
  path(ctx, [[3, 5], [21, 5], [18, 9], [6, 9]], INK.brown)
  rect(ctx, 6, 1, 6, 4, INK.white)
  line(ctx, 15, 4, 24, 0, INK.grey, 1.5)
  line(ctx, 24, 0, 24, 27, INK.white, 1)
  disc(ctx, 24, 28, 3, INK.white)
  drawFish(ctx, 36, 29, -1, 1, 0)
  drawFish(ctx, 10, 20, 1, 0, 0)
  ctx.fillStyle = INK.pink
  ctx.beginPath()
  ctx.arc(37, 15, 5, Math.PI, Math.PI * 2)
  ctx.fill()
  ;[34, 37, 40].forEach((x) => line(ctx, x, 16, x, 21, INK.pink, 1))
}

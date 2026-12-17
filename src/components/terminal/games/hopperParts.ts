import { INK, clamp, disc, line, rect, text } from './draw'
import { FIELD } from './game'

export type Kind = 'rock' | 'moving' | 'crumble' | 'spring'

/** A ledge. `y` is the height of its top; heights grow upward, the screen's y grows downward. */
export type Plat = {
  x: number
  y: number
  w: number
  kind: Kind
  /** Where a moving ledge swings around */
  base: number
  amp: number
  phase: number
  speed: number
  /** Seconds until a stepped-on crumbling ledge lets go; -1 while untouched */
  crack: number
  broken: boolean
  /** Falling speed once broken */
  fall: number
  /** Spring squash timer */
  press: number
}

export type Spark = { x: number; y: number; vx: number; vy: number; life: number; span: number; color: string; size: number }

/** What drawing needs to see of the game */
export interface Scene {
  t: number
  px: number
  h: number
  vy: number
  face: number
  squash: number
  camH: number
  lavaH: number
  shake: number
  flash: number
  dead: boolean
  deadT: number
  score: number
  plats: readonly Plat[]
  sparks: readonly Spark[]
}

const KIND_COLOR: Record<Kind, [string, string]> = {
  rock: ['#b9d3dc', '#4a6b79'],
  moving: ['#8fd0ff', INK.blue],
  crumble: ['#c98d57', INK.brown],
  spring: ['#b9d3dc', '#4a6b79'],
}

/** Screen y of a height */
const sy = (s: Scene, h: number) => FIELD.h - (h - s.camH)

function backdrop(ctx: CanvasRenderingContext2D, s: Scene) {
  rect(ctx, 0, 0, FIELD.w, FIELD.h, INK.night)
  // Rock strata drift slower than the ledges, which gives depth
  const off = (s.camH * 0.4) % 48
  for (let i = -1; i < 6; i++) {
    const y = FIELD.h - (i * 48 - off) - 24
    rect(ctx, 0, y, FIELD.w, 2, '#0f2530')
    rect(ctx, (i * 71) % 300, y + 2, 60, 2, '#0f2530')
  }
}

function drawPlat(ctx: CanvasRenderingContext2D, s: Scene, p: Plat) {
  const y = sy(s, p.y)
  if (y < 10 || y > FIELD.h + 20) return
  const [top, body] = KIND_COLOR[p.kind]
  const shake = p.crack > 0 ? Math.sin(s.t * 90) * 1.5 : 0
  const x = p.x - p.w / 2 + shake
  // Drawn again a screen over so a ledge crossing the edge shows on both sides
  const copies = x < 0 ? [0, FIELD.w] : x + p.w > FIELD.w ? [0, -FIELD.w] : [0]
  copies.forEach((o) => {
    rect(ctx, x + o, y, p.w, 8, body)
    rect(ctx, x + o, y, p.w, 3, top)
    if (p.kind === 'crumble') {
      line(ctx, x + o + p.w * 0.3, y, x + o + p.w * 0.4, y + 6, INK.black, 1)
      line(ctx, x + o + p.w * 0.7, y, x + o + p.w * 0.6, y + 6, INK.black, 1)
    }
    if (p.kind === 'moving') rect(ctx, x + o + p.w / 2 - 3, y + 3, 6, 2, INK.white)
    if (p.kind === 'spring') {
      const squash = p.press > 0 ? 2 : 7
      rect(ctx, x + o + p.w / 2 - 5, y - squash, 10, squash, INK.yellow)
      rect(ctx, x + o + p.w / 2 - 5, y - squash, 10, 2, INK.orange)
    }
  })
}

function drawHopper(ctx: CanvasRenderingContext2D, s: Scene) {
  const stretch = clamp(s.vy / 500, -0.15, 0.3)
  const w = 13 * (1 + s.squash * 0.6 - stretch * 0.3)
  const hh = 14 * (1 - s.squash * 0.6 + stretch)
  const y = sy(s, s.h)
  const burnt = s.dead && Math.floor(s.deadT * 14) % 2 === 0
  const body = s.dead ? (burnt ? INK.orange : INK.black) : INK.green
  const copies = s.px < 12 ? [0, FIELD.w] : s.px > FIELD.w - 12 ? [0, -FIELD.w] : [0]
  copies.forEach((o) => {
    const x = s.px + o
    rect(ctx, x - w / 2, y - hh, w, hh, body)
    rect(ctx, x - w / 2, y - hh, w, 3, s.dead ? INK.red : '#9bffc0')
    rect(ctx, x - w / 2 + 1, y - 2, 3, 2, INK.black)
    rect(ctx, x + w / 2 - 4, y - 2, 3, 2, INK.black)
    const ex = x + s.face * 2 - 3
    rect(ctx, ex, y - hh + 4, 3, 4, INK.white)
    rect(ctx, ex + 3, y - hh + 4, 3, 4, INK.white)
    rect(ctx, ex + 1 + s.face, y - hh + 5, 2, 2, INK.black)
    rect(ctx, ex + 4 + s.face, y - hh + 5, 2, 2, INK.black)
  })
}

function drawLava(ctx: CanvasRenderingContext2D, s: Scene) {
  const top = sy(s, s.lavaH)
  for (let x = 0; x < FIELD.w; x += 8) {
    const wave = Math.sin(s.t * 3 + x * 0.09) * 2.5
    rect(ctx, x, top + wave, 8, FIELD.h, INK.red)
    rect(ctx, x, top + wave, 8, 4, INK.orange)
    rect(ctx, x, top + wave, 8, 1.5, INK.yellow)
  }
  // Heat haze above the surface
  ctx.globalAlpha = 0.12
  rect(ctx, 0, top - 14, FIELD.w, 14, INK.orange)
  ctx.globalAlpha = 1
}

function drawSparks(ctx: CanvasRenderingContext2D, s: Scene) {
  s.sparks.forEach((k) => {
    if (k.life <= 0) return
    ctx.globalAlpha = clamp(k.life / k.span, 0, 1)
    rect(ctx, k.x, sy(s, k.y), k.size, k.size, k.color)
  })
  ctx.globalAlpha = 1
}

function drawHud(ctx: CanvasRenderingContext2D, s: Scene) {
  rect(ctx, 0, 0, FIELD.w, 14, INK.black)
  text(ctx, `${s.score} m`, 6, 7.5, INK.yellow, 10, 'left')
  text(ctx, 'HOPPER', FIELD.w - 6, 7.5, INK.grey, 10, 'right')
  if (s.t < 2.5 && s.h < 100) {
    ctx.globalAlpha = 0.7
    rect(ctx, 100, 18, 120, 14, INK.black)
    ctx.globalAlpha = 1
    text(ctx, '< LEFT   RIGHT >', FIELD.w / 2, 25.5, INK.white, 10)
  }
}

export function drawScene(ctx: CanvasRenderingContext2D, s: Scene) {
  ctx.save()
  if (s.shake > 0) ctx.translate(Math.sin(s.t * 130) * s.shake, Math.cos(s.t * 110) * s.shake)
  backdrop(ctx, s)
  s.plats.forEach((p) => drawPlat(ctx, s, p))
  drawLava(ctx, s)
  drawHopper(ctx, s)
  drawSparks(ctx, s)
  ctx.restore()
  if (s.flash > 0) {
    ctx.globalAlpha = clamp(s.flash, 0, 0.5)
    rect(ctx, 0, 0, FIELD.w, FIELD.h, INK.white)
    ctx.globalAlpha = 1
  }
  drawHud(ctx, s)
}

export function drawIcon(ctx: CanvasRenderingContext2D) {
  rect(ctx, 0, 0, 48, 36, INK.night)
  ctx.fillStyle = INK.slate
  ctx.beginPath()
  ctx.moveTo(0, 36)
  ctx.lineTo(14, 14)
  ctx.lineTo(34, 14)
  ctx.lineTo(48, 36)
  ctx.fill()
  rect(ctx, 0, 30, 48, 6, INK.red)
  rect(ctx, 0, 30, 48, 2, INK.orange)
  rect(ctx, 6, 22, 14, 3, INK.grey)
  rect(ctx, 28, 15, 14, 3, INK.grey)
  disc(ctx, 35, 8, 5, INK.green)
  rect(ctx, 33, 6, 2, 3, INK.white)
  rect(ctx, 37, 6, 2, 3, INK.white)
  line(ctx, 8, 12, 8, 4, INK.yellow, 2)
  line(ctx, 5, 7, 8, 3, INK.yellow, 2)
  line(ctx, 11, 7, 8, 3, INK.yellow, 2)
}

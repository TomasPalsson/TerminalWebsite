import { INK, clamp, disc, line, rect, sprite, text } from './draw'
import { FIELD } from './game'

/** Play area: the ceiling clamps the bird, the sea kills it */
export const TOP = 20
export const SEA = 206
export const BIRD_X = 84
export const STACK_W = 30

export type Stack = { x: number; gapY: number; gap: number; passed: boolean }
export type Spark = { x: number; y: number; vx: number; vy: number; life: number; span: number; color: string; size: number }

/** Everything the picture needs; the game class provides it */
export type Scene = {
  t: number
  scroll: number
  started: boolean
  birdY: number
  tilt: number
  squash: number
  wing: number
  stacks: readonly Stack[]
  sparks: readonly Spark[]
  score: number
  shake: number
  flash: number
  dead: boolean
}

const BODY = ['..kkkk....', '.kkkkkk...', '.kkwwwwoo.', '.kkwkwwooo', '.kkwwwwoo.', '.kkkwwww..', '..kkwwww..', '...wwww...', '....oo....']
const PALETTE = { k: '#10171c', w: INK.white, o: INK.orange }

function ridge(ctx: CanvasRenderingContext2D, scroll: number, base: number, amp: number, color: string, seed: number) {
  ctx.fillStyle = color
  ctx.beginPath()
  ctx.moveTo(0, SEA)
  for (let x = 0; x <= FIELD.w + 10; x += 10) {
    const u = x + scroll
    ctx.lineTo(x, base - amp * (0.55 + 0.3 * Math.sin(u * 0.021 + seed) + 0.15 * Math.sin(u * 0.067 + seed * 2)))
  }
  ctx.lineTo(FIELD.w + 10, SEA)
  ctx.fill()
}

function drawSky(ctx: CanvasRenderingContext2D, s: Scene) {
  rect(ctx, 0, 0, FIELD.w, SEA, '#10303c')
  rect(ctx, 0, 120, FIELD.w, 50, '#15394a')
  rect(ctx, 0, 165, FIELD.w, SEA - 165, '#1b4658')
  disc(ctx, 250, 62, 16, '#f4f0cf')
  disc(ctx, 255, 58, 14, '#10303c')
  ridge(ctx, s.scroll * 0.15, 150, 70, '#173544', 1)
  ridge(ctx, s.scroll * 0.4, 190, 60, '#0f2631', 4)
}

function drawStack(ctx: CanvasRenderingContext2D, k: Stack) {
  const top = k.gapY - k.gap / 2
  const bottom = k.gapY + k.gap / 2
  rect(ctx, k.x, 0, STACK_W, top, '#466f86')
  rect(ctx, k.x, bottom, STACK_W, SEA - bottom, '#466f86')
  for (let c = 1; c < 4; c++) {
    const cx = k.x + c * 7.5
    line(ctx, cx, 0, cx, top, '#1a2f3a', 1)
    line(ctx, cx, bottom, cx, SEA, '#1a2f3a', 1)
  }
  rect(ctx, k.x, 0, 4, top, '#6fa0b8')
  rect(ctx, k.x, bottom, 4, SEA - bottom, '#6fa0b8')
  rect(ctx, k.x - 3, top - 7, STACK_W + 6, 7, '#8fc0d4')
  rect(ctx, k.x - 3, bottom, STACK_W + 6, 7, '#8fc0d4')
  rect(ctx, k.x - 3, top - 2, STACK_W + 6, 2, '#1a2f3a')
  rect(ctx, k.x - 3, bottom + 5, STACK_W + 6, 2, '#1a2f3a')
}

function drawSea(ctx: CanvasRenderingContext2D, t: number) {
  ctx.fillStyle = '#1d6f93'
  ctx.beginPath()
  ctx.moveTo(0, FIELD.h)
  for (let x = 0; x <= FIELD.w; x += 8) ctx.lineTo(x, SEA + 2 + Math.sin(x * 0.045 + t * 2.4) * 3)
  ctx.lineTo(FIELD.w, FIELD.h)
  ctx.fill()
  rect(ctx, 0, SEA + 14, FIELD.w, FIELD.h - SEA - 14, '#165a79')
  for (let x = 0; x < FIELD.w; x += 8) rect(ctx, x, SEA + 1 + Math.sin(x * 0.045 + t * 2.4) * 3, 8, 2, '#a5dff0')
  for (let x = 0; x < FIELD.w; x += 40) rect(ctx, (x + t * 18) % FIELD.w, SEA + 22 + ((x / 40) % 3) * 6, 16, 2, '#3f93b5')
}

function drawBird(ctx: CanvasRenderingContext2D, s: Scene) {
  ctx.save()
  ctx.translate(BIRD_X, s.birdY)
  ctx.rotate(s.tilt)
  ctx.scale(1.35 * (1 + 0.22 * s.squash), 1.35 * (1 - 0.22 * s.squash))
  sprite(ctx, BODY, PALETTE, -10, -9, 2)
  // Wing swings up just after a flap, then rests
  const up = s.wing > 0
  rect(ctx, -8, up ? -9 : 0, 8, up ? 6 : 5, '#2a3942')
  rect(ctx, -8, up ? -9 : 0, 8, 1, INK.grey)
  ctx.restore()
}

function drawSparks(ctx: CanvasRenderingContext2D, sparks: readonly Spark[]) {
  sparks.forEach((p) => {
    if (p.life > 0) rect(ctx, p.x - p.size / 2, p.y - p.size / 2, p.size, p.size, p.color)
  })
}

export function drawHud(ctx: CanvasRenderingContext2D, score: number) {
  rect(ctx, 0, 0, FIELD.w, 14, INK.black)
  rect(ctx, 0, 14, FIELD.w, 1, INK.slate)
  text(ctx, `SCORE ${score}`, 6, 7.5, INK.yellow, 10, 'left')
  text(ctx, 'FLAP: A / UP / CLICK', FIELD.w - 6, 7.5, INK.grey, 9, 'right')
}

export function drawScene(ctx: CanvasRenderingContext2D, s: Scene) {
  ctx.save()
  const sh = s.shake
  if (sh > 0) ctx.translate(Math.sin(s.t * 91) * sh, Math.cos(s.t * 77) * sh)
  drawSky(ctx, s)
  s.stacks.forEach((k) => {
    if (k.x < FIELD.w + 6 && k.x > -STACK_W - 6) drawStack(ctx, k)
  })
  drawSea(ctx, s.t)
  drawBird(ctx, s)
  drawSparks(ctx, s.sparks)
  ctx.restore()
  if (!s.started) {
    text(ctx, 'PRESS A TO FLAP', FIELD.w / 2, 150, INK.white, 12)
    text(ctx, 'fly through the gaps', FIELD.w / 2, 166, INK.grey, 10)
  }
  drawHud(ctx, s.score)
  if (s.flash > 0) {
    ctx.globalAlpha = clamp(s.flash * 5, 0, 0.7)
    rect(ctx, 0, 0, FIELD.w, FIELD.h, INK.white)
    ctx.globalAlpha = 1
  }
}

export function drawIcon(ctx: CanvasRenderingContext2D) {
  rect(ctx, 0, 0, 48, 36, '#10303c')
  rect(ctx, 0, 30, 48, 6, '#1d6f93')
  rect(ctx, 0, 30, 48, 1, '#a5dff0')
  rect(ctx, 8, 0, 9, 11, '#6fa0b8')
  rect(ctx, 6, 9, 13, 3, '#8fc0d4')
  rect(ctx, 8, 24, 9, 7, '#6fa0b8')
  rect(ctx, 6, 22, 13, 3, '#8fc0d4')
  rect(ctx, 33, 0, 9, 4, '#6fa0b8')
  rect(ctx, 31, 3, 13, 3, '#8fc0d4')
  rect(ctx, 33, 17, 9, 14, '#6fa0b8')
  rect(ctx, 31, 15, 13, 3, '#8fc0d4')
  sprite(ctx, BODY, PALETTE, 17, 11, 2)
  rect(ctx, 18, 16, 7, 3, '#2a3942')
}

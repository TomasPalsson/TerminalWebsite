import { INK, clear, disc, rect, text } from './draw'
import { FIELD, TICK } from './game'

export const CELL = 16
/** The thin strip for score, lives and the time bar sits above the field of play */
export const TOP = 14
export const ROWS = 14
export const START_ROW = 13
export const MEDIAN_ROW = 5
export const PENS = 5
export const PEN_W = 32
export const penLeft = (i: number) => 16 + i * 64
export const rowY = (row: number) => TOP + row * CELL

/** Lanes are loops: this long, so an item leaving one side comes back on the other while hidden */
const PERIOD = 480
const MARGIN = 80

export type Item = { off: number; w: number; look: number }
export type Lane = { row: number; river: boolean; dir: 1 | -1; speed: number; phase: number; items: Item[] }

const mod = (a: number, n: number) => ((a % n) + n) % n

/** Where an item's left edge is on screen */
export const itemX = (lane: Lane, item: Item) => mod(item.off + lane.dir * lane.phase, PERIOD) - MARGIN

/** Items are spread over equal slots, so gaps stay fair all the way round the loop */
export function makeLane(row: number, level: number, random: () => number): Lane {
  const river = row < MEDIAN_ROW
  const n = river ? 4 : level < 3 ? 3 : level < 6 ? 4 : 5
  const slot = PERIOD / n
  const slack = river ? 6 + level * 2 : Math.max(8, 30 - level * 2)
  const items: Item[] = []
  for (let k = 0; k < n; k++) {
    const truck = !river && n < 6 && random() < 0.3
    const w = river ? Math.round(58 - level * 1.5 + random() * 18) : truck ? 40 : 22
    items.push({ off: k * slot + random() * slack, w, look: Math.floor(random() * 5) })
  }
  const speed = river ? 16 + level * 2.5 + random() * 12 : 24 + level * 3.5 + random() * 20
  return { row, river, dir: row % 2 ? 1 : -1, speed, phase: random() * PERIOD, items }
}

/** The vehicle touching a sheep at x, if any */
export function hit(lane: Lane, x: number, half: number): Item | undefined {
  return lane.items.find((it) => {
    const left = itemX(lane, it)
    return x + half > left && x - half < left + it.w
  })
}

/** Standing on ice, with a pixel or two of mercy at the edges */
export const onFloe = (lane: Lane, x: number) =>
  lane.items.some((it) => {
    const left = itemX(lane, it)
    return x >= left - 2 && x <= left + it.w + 2
  })

type Spark = { x: number; y: number; vx: number; vy: number; life: number; max: number; color: string; size: number }

/** A fixed pool of specks, so bursts never allocate */
export class Particles {
  private pool: Spark[] = Array.from({ length: 56 }, () => ({ x: 0, y: 0, vx: 0, vy: 0, life: 0, max: 1, color: '', size: 2 }))
  private next = 0

  burst(x: number, y: number, count: number, color: string, random: () => number, speed = 60) {
    for (let i = 0; i < count; i++) {
      const s = this.pool[this.next]
      this.next = (this.next + 1) % this.pool.length
      const angle = random() * Math.PI * 2
      const v = speed * (0.4 + random() * 0.6)
      Object.assign(s, { x, y, vx: Math.cos(angle) * v, vy: Math.sin(angle) * v - 20, life: 0.4 + random() * 0.3, color, size: 2 + Math.floor(random() * 2) })
      s.max = s.life
    }
  }

  update() {
    for (const s of this.pool) {
      if (s.life <= 0) continue
      s.life -= TICK
      s.x += s.vx * TICK
      s.y += s.vy * TICK
      s.vy += 140 * TICK
    }
  }

  draw(ctx: CanvasRenderingContext2D) {
    for (const s of this.pool) {
      if (s.life <= 0) continue
      ctx.globalAlpha = Math.min(1, (s.life / s.max) * 1.5)
      rect(ctx, s.x - s.size / 2, s.y - s.size / 2, s.size, s.size, s.color)
    }
    ctx.globalAlpha = 1
  }
}

const GRASS = '#1f6b3a'
const WATER = '#123f66'
const ASPHALT = '#2a3640'

export function drawBoard(ctx: CanvasRenderingContext2D, clock: number, pens: readonly boolean[]) {
  clear(ctx, INK.black)
  rect(ctx, 0, rowY(0), FIELD.w, CELL, '#14452a')
  rect(ctx, 0, rowY(1), FIELD.w, 4 * CELL, WATER)
  for (let r = 1; r < MEDIAN_ROW; r++) {
    for (let i = 0; i < 7; i++) rect(ctx, mod(i * 53 + r * 29 + clock * (r % 2 ? 9 : -9), FIELD.w), rowY(r) + 5 + ((i * 7) % 6), 8, 1, '#2b6a9a')
  }
  rect(ctx, 0, rowY(MEDIAN_ROW), FIELD.w, CELL, GRASS)
  rect(ctx, 0, rowY(6), FIELD.w, 6 * CELL, ASPHALT)
  for (let r = 7; r < 12; r++) for (let x = 0; x < FIELD.w; x += 28) rect(ctx, x + 4, rowY(r) - 1, 14, 2, '#51636e')
  rect(ctx, 0, rowY(12), FIELD.w, 2 * CELL + 2, GRASS)
  for (let i = 0; i < 24; i++) rect(ctx, (i * 37) % FIELD.w, rowY(12) + ((i * 11) % 30), 2, 3, '#2f8a4c')
  drawPens(ctx, clock, pens)
}

function drawPens(ctx: CanvasRenderingContext2D, clock: number, pens: readonly boolean[]) {
  const y = rowY(0)
  for (let i = 0; i < PENS; i++) {
    const x = penLeft(i)
    rect(ctx, x, y, PEN_W, CELL, '#3b2a18')
    const glow = Math.floor(clock * 3) % 2 === 0 ? INK.yellow : INK.orange
    if (pens[i]) {
      sheep(ctx, x + PEN_W / 2, y + 8, 1, 1, 0, 1)
      continue
    }
    rect(ctx, x, y, PEN_W, 2, glow)
    rect(ctx, x, y, 2, CELL, glow)
    rect(ctx, x + PEN_W - 2, y, 2, CELL, glow)
  }
  for (let x = 4; x < FIELD.w; x += 12) if (!pens.some((_, i) => x > penLeft(i) - 6 && x < penLeft(i) + PEN_W)) rect(ctx, x, y + 5, 5, 6, '#2e7a46')
}

const CAR_COLORS = [INK.red, INK.blue, INK.orange, INK.pink, INK.purple]

function vehicle(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, dir: number, look: number) {
  const truck = w > 30
  const body = truck ? INK.yellow : CAR_COLORS[look % CAR_COLORS.length]
  rect(ctx, x, y + 2, w, 12, body)
  rect(ctx, x, y + 12, w, 2, 'rgba(0,0,0,0.3)')
  const front = dir > 0 ? x + w : x
  if (truck) rect(ctx, dir > 0 ? x + w - 12 : x, y + 2, 12, 12, CAR_COLORS[look % CAR_COLORS.length])
  rect(ctx, dir > 0 ? front - 7 : front + 3, y + 4, 4, 8, '#bfe6f5')
  rect(ctx, dir > 0 ? front - 2 : front, y + 3, 2, 3, INK.yellow)
  rect(ctx, dir > 0 ? front - 2 : front, y + 10, 2, 3, INK.yellow)
  rect(ctx, x + 3, y + 13, 5, 2, INK.black)
  rect(ctx, x + w - 8, y + 13, 5, 2, INK.black)
}

function floe(ctx: CanvasRenderingContext2D, x: number, y: number, w: number) {
  rect(ctx, x + 2, y + 1, w - 4, 14, '#8cc4dc')
  rect(ctx, x, y + 3, w, 10, '#8cc4dc')
  rect(ctx, x + 2, y + 2, w - 4, 8, '#d9f1fa')
  rect(ctx, x + 1, y + 4, w - 2, 5, '#d9f1fa')
  rect(ctx, x + 6, y + 4, 10, 1, INK.white)
  rect(ctx, x + w * 0.6, y + 8, 7, 1, '#a9d5e8')
}

export function drawLane(ctx: CanvasRenderingContext2D, lane: Lane) {
  const y = rowY(lane.row)
  for (const it of lane.items) {
    const x = itemX(lane, it)
    if (x > FIELD.w || x + it.w < 0) continue
    if (lane.river) floe(ctx, x, y, it.w)
    else vehicle(ctx, x, y, it.w, lane.dir, it.look)
  }
}

/** A sheep centred on (cx, cy), facing (dx, dy), stretched by (sx, sy) */
export function sheep(ctx: CanvasRenderingContext2D, cx: number, cy: number, sx: number, sy: number, dx: number, dy: number) {
  ctx.save()
  ctx.translate(cx, cy)
  ctx.scale(sx * 1.3, sy * 1.3)
  rect(ctx, -4, 3, 2, 4, INK.black)
  rect(ctx, 2, 3, 2, 4, INK.black)
  // dark rim so the white fleece reads on ice and on white-ish lane paint
  disc(ctx, 0, 1, 7, INK.black)
  disc(ctx, -3.5, -1, 4.5, INK.black)
  disc(ctx, 3.5, -1, 4.5, INK.black)
  disc(ctx, 0, 1, 5.5, INK.white)
  disc(ctx, -3.5, -1, 3, INK.white)
  disc(ctx, 3.5, -1, 3, INK.white)
  const hx = dx * 5
  const hy = dy === 0 ? 0 : dy * 5
  disc(ctx, hx, hy - (dy === 0 ? 1 : 0), 2.6, '#3a3340')
  rect(ctx, hx - 2, hy - 2 - (dy === 0 ? 1 : 0), 1, 1, INK.white)
  rect(ctx, hx + 1, hy - 2 - (dy === 0 ? 1 : 0), 1, 1, INK.white)
  ctx.restore()
}

export type HudState = { score: number; lives: number; level: number; timeLeft: number; clock: number }

export function drawHud(ctx: CanvasRenderingContext2D, h: HudState) {
  rect(ctx, 0, 0, FIELD.w, TOP, INK.black)
  text(ctx, `SCORE ${h.score}`, 4, 5, INK.white, 10, 'left')
  text(ctx, `LV ${h.level}`, FIELD.w - 4, 5, INK.white, 10, 'right')
  for (let i = 0; i < 3; i++) {
    if (i < h.lives) {
      disc(ctx, 146 + i * 12, 5, 4, INK.white)
      disc(ctx, 146 + i * 12, 4, 2, '#3a3340')
    } else disc(ctx, 146 + i * 12, 5, 3, INK.slate)
  }
  const frac = Math.max(0, Math.min(1, h.timeLeft))
  const color = frac > 0.5 ? INK.green : frac > 0.25 ? INK.yellow : Math.floor(h.clock * 6) % 2 ? INK.red : INK.orange
  rect(ctx, 0, 11, FIELD.w, 3, INK.slate)
  rect(ctx, 0, 11, FIELD.w * frac, 3, color)
}

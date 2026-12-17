import { INK, clear, disc, rect, sprite } from './draw'
import { FIELD } from './game'

/** Where the lava field starts, and where the horse stands */
export const GROUND = 200
export const HORSE_X = 56
/** Top of the thin strip with the score; play never goes under it */
export const STRIP = 16

const rgb = (hex: string) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16))

/** Blends two #rrggbb colours; t = 0 gives a, t = 1 gives b */
export function mix(a: string, b: string, t: number) {
  const [x, y] = [rgb(a), rgb(b)]
  const [r, g, bl] = x.map((v, i) => Math.round(v + (y[i] - v) * Math.min(1, Math.max(0, t))))
  return `rgb(${r},${g},${bl})`
}

/** Seconds in one full day. It starts in the morning, so the first night falls at about 38 s. */
export const DAY = 90

/** 1 at noon, 0 at midnight */
export const daylight = (t: number) => 0.5 + 0.5 * Math.cos((t / DAY) * Math.PI * 2 + 0.5)

export type Obstacle = { kind: 'rock' | 'raven'; x: number; w: number; h: number }

/** The vertical band an obstacle fills above the ground */
export const band = (o: Obstacle) => (o.kind === 'rock' ? { lo: 0, hi: o.h - 2 } : { lo: 24, hi: 38 })

type Pen = CanvasRenderingContext2D

export function drawSky(ctx: Pen, light: number, t: number) {
  clear(ctx, mix('#05080b', '#3f8fd0', light))
  const warm = Math.max(0, 1 - Math.abs(light - 0.45) * 4.5) * 0.55
  const horizon = mix(mix('#1c3446', '#a8dcf0', light), '#ff9d3c', warm)
  const top = mix('#05080b', '#3f8fd0', light)
  for (let i = 0; i < 6; i++) rect(ctx, 0, STRIP + i * 31, FIELD.w, 32, mix(top, horizon, (i + 1) / 6))
  disc(ctx, 250, 56 + (1 - light) * 230, 10, INK.yellow)
  disc(ctx, 70, 50 + light * 260, 8, INK.white)
  if (light > 0.45) return
  for (let i = 0; i < 26; i++) {
    if ((i * 7 + Math.floor(t * 3)) % 5 === 0) continue
    rect(ctx, (i * 97 + 13) % FIELD.w, 20 + ((i * 53) % 110), i % 3 ? 1.5 : 2.5, i % 3 ? 1.5 : 2.5, INK.white)
  }
}

function volcano(ctx: Pen, x: number, w: number, h: number, color: string, glow: number) {
  ctx.fillStyle = color
  ctx.beginPath()
  ctx.moveTo(x - w / 2, GROUND)
  ctx.lineTo(x - w * 0.07, GROUND - h)
  ctx.lineTo(x + w * 0.07, GROUND - h)
  ctx.lineTo(x + w / 2, GROUND)
  ctx.fill()
  rect(ctx, x - w * 0.07, GROUND - h - 2, w * 0.14, 3, mix(color, INK.orange, 0.75 + glow * 0.25))
  if (glow > 0.15) rect(ctx, x - 1, GROUND - h, 2, h * 0.3, mix(color, INK.orange, glow))
}

const FAR = [{ x: 70, w: 190, h: 92 }, { x: 290, w: 140, h: 62 }, { x: 410, w: 170, h: 78 }]
const NEAR = [{ x: 30, w: 150, h: 34 }, { x: 190, w: 110, h: 26 }, { x: 330, w: 170, h: 40 }]

/** Two layers of volcanoes that slide past slower than the ground does */
export function drawRange(ctx: Pen, dist: number, light: number) {
  const glow = 1 - light
  const layers = [
    { set: FAR, speed: 0.06, color: mix('#0e1d28', '#6b8fa8', light), lava: glow },
    { set: NEAR, speed: 0.16, color: mix('#0a141b', '#3f5f6e', light), lava: glow * 0.6 },
  ]
  layers.forEach(({ set, speed, color, lava }) => {
    const shift = (dist * speed) % 520
    set.forEach((v) => [0, 520].forEach((wrap) => volcano(ctx, v.x + wrap - shift, v.w, v.h, color, lava)))
  })
}

export function drawGround(ctx: Pen, dist: number, light: number) {
  rect(ctx, 0, GROUND, FIELD.w, FIELD.h - GROUND, mix('#17141a', '#352f2b', light))
  rect(ctx, 0, GROUND, FIELD.w, 2, mix('#1a3a46', '#6a625a', light))
  for (let k = 0; k < 14; k++) {
    rect(ctx, (((k * 29 - dist) % 406) + 406) % 406, 208 + ((k * 5) % 3) * 11, 7 + (k % 4) * 3, 2, mix('#1d1b20', '#4d4540', light))
  }
  for (let k = 0; k < 4; k++) {
    const x = (k * 120 - (dist % 480) + 480) % 480
    rect(ctx, x, 222 + (k % 2) * 8, 16, 1.5, mix('#ff5a52', '#ff9d3c', k / 3))
  }
}

export function drawRock(ctx: Pen, o: Obstacle, ground = GROUND) {
  const { x, w, h } = o
  // lighter than the ground and edged in orange, so a rock never melts into the lava field
  ctx.fillStyle = '#4a3340'
  ctx.beginPath()
  ctx.moveTo(x - 1, ground + 1)
  ;[[0.12, 0.55], [0.3, 1], [0.55, 0.78], [0.78, 0.95], [1.02, 0]].forEach(([fx, fy]) => ctx.lineTo(x + w * fx, ground - h * fy))
  ctx.lineTo(x + w + 1, ground + 1)
  ctx.fill()
  ctx.strokeStyle = INK.orange
  ctx.lineWidth = 1.5
  ctx.stroke()
  rect(ctx, x + w * 0.3 - 2, ground - h, 5, 2, '#5a5560')
  rect(ctx, x + w * 0.78 - 2, ground - h * 0.95, 4, 2, '#5a5560')
  rect(ctx, x + w * 0.45, ground - h * 0.7, 2, h * 0.5, INK.orange)
  rect(ctx, x + w * 0.2, ground - h * 0.35, w * 0.3, 2, INK.red)
}

export function drawRaven(ctx: Pen, o: Obstacle, t: number) {
  const [cx, cy] = [o.x + o.w / 2 + 3, GROUND - 31 + Math.sin(t * 6 + o.x * 0.05)]
  const flap = Math.sin(t * 22) > 0
  disc(ctx, cx, cy, 8, INK.purple)
  disc(ctx, cx, cy, 6.5, '#241a36')
  disc(ctx, cx - 8, cy - 2, 4.5, '#241a36')
  rect(ctx, cx - 17, cy - 3, 6, 3, INK.yellow)
  rect(ctx, cx - 9, cy - 4, 2, 2, INK.red)
  ctx.fillStyle = '#33264d'
  ctx.beginPath()
  ctx.moveTo(cx - 3, cy - 2)
  ctx.lineTo(cx + 6, cy - 2)
  ctx.lineTo(cx + 12, cy + (flap ? -15 : 11))
  ctx.lineTo(cx - 1, cy + (flap ? -10 : 8))
  ctx.fill()
  rect(ctx, cx + 7, cy - 1, 9, 3, '#241a36')
}

const BODY = [
  '........MBB..',
  '.......MBBBB.',
  'M.BBBBMBBDBBB',
  'MMBBBBBBBBBBB',
  'MBBBBBBBBBB..',
  '.BBBBBBBBB...',
  '.BBBBBBBB....',
]
const PALETTE = { B: INK.brown, M: INK.white, D: INK.black }

export type HorsePose = { x: number; feet: number; phase: number; air: boolean; sq: number; duck: boolean; spin: number }

/** The Icelandic horse: a stocky chestnut with a pale mane; legs are drawn apart so they can swing */
export function drawHorse(ctx: Pen, p: HorsePose) {
  ctx.save()
  ctx.translate(p.x + 17, p.feet - 14)
  ctx.rotate(p.spin)
  ctx.translate(0, 14)
  ctx.scale(1.3 * (1 - p.sq * 0.8 + (p.duck ? 0.12 : 0)), 1.3 * ((p.duck ? 0.6 : 1) + p.sq))
  sprite(ctx, BODY, PALETTE, -13, -22)
  for (let i = 0; i < 4; i++) {
    const swing = p.air ? (i < 2 ? -4 : 4) : Math.sin(p.phase + (i % 2) * Math.PI) * 4
    const lift = p.air ? 3 : Math.max(0, Math.cos(p.phase + (i % 2) * Math.PI)) * 3
    rect(ctx, (i < 2 ? -11 : 3) + (i % 2) * 3 + swing, -8, 2, 8 - lift, '#6b3f1f')
    rect(ctx, (i < 2 ? -11 : 3) + (i % 2) * 3 + swing, -2 - lift, 2, 2, INK.black)
  }
  ctx.restore()
}

type Bit = { x: number; y: number; vx: number; vy: number; life: number; max: number; size: number; color: string; grav: number }

/** A fixed pool of specks: dust, embers and feathers, reused round and round */
export class Specks {
  private bits: Bit[] = Array.from({ length: 56 }, () => ({ x: 0, y: 0, vx: 0, vy: 0, life: 0, max: 1, size: 2, color: INK.white, grav: 0 }))
  private next = 0

  emit(x: number, y: number, vx: number, vy: number, life: number, size: number, color: string, grav = 0) {
    this.bits[this.next] = { x, y, vx, vy, life, max: life, size, color, grav }
    this.next = (this.next + 1) % this.bits.length
  }

  update(dt: number) {
    this.bits.forEach((b) => {
      if (b.life <= 0) return
      b.life -= dt
      b.vy += b.grav * dt
      b.x += b.vx * dt
      b.y += b.vy * dt
    })
  }

  draw(ctx: Pen) {
    this.bits.forEach((b) => {
      if (b.life > 0) rect(ctx, b.x, b.y, b.size * (0.4 + (0.6 * b.life) / b.max), b.size * (0.4 + (0.6 * b.life) / b.max), b.color)
    })
  }
}

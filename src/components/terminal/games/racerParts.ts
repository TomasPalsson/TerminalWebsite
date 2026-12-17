import { INK, line, rect, text } from './draw'
import { FIELD } from './game'

/** World units: a segment is SEG long, ROAD is half the road's width, the camera sits CAM_H above the tarmac */
export const SEG = 200
export const ROAD = 1000
export const CAM_H = 800
export const CAM_D = 0.84
export const PLAYER_Z = 1000
export const DRAW = 100
export const HORIZON = 100
/** Pixels per unit of (scale * world size) */
export const PX = 160
/** Segments in one lap; a multiple of 6 so the stripes join up where the lap wraps */
export const LAP = 1800

export type Track = {
  n: number
  curve: Float32Array
  /** Height at the start of each segment; one longer than `n`, ending where it began */
  y: Float32Array
  zone: Uint8Array
  /** Two per segment (left, right): 0 nothing, 1 post, 2 sheep, 3 rock, 4 farm, 5 lupine */
  prop: Uint8Array
  /** How far from the middle of the road, in road half-widths */
  propX: Float32Array
}

type Parts = { curve: number[]; y: number[]; zone: number[] }

const smooth = (a: number, b: number, t: number) => a + (b - a) * (0.5 - Math.cos(t * Math.PI) / 2)
const last = (list: number[]) => list[list.length - 1]

/** Eases a bend in, holds it, eases it out; the height moves by `dy` across the whole section */
function addSection(p: Parts, [enter, hold, leave]: [number, number, number], curve: number, dy: number, zone: number) {
  const start = last(p.y)
  const total = enter + hold + leave
  for (let k = 0; k < total; k++) {
    const bend = k < enter ? smooth(0, curve, k / enter) : k < enter + hold ? curve : smooth(curve, 0, (k - enter - hold) / leave)
    p.curve.push(bend)
    p.zone.push(zone)
    p.y.push(smooth(start, start + dy, (k + 1) / total))
  }
}

const GRASS_KINDS = [[5, 5, 2, 2, 3, 4], [3, 3, 3, 2, 5], [3, 3, 2, 4]]

function scatter(random: () => number, n: number, zone: Uint8Array) {
  const prop = new Uint8Array(n * 2)
  const propX = new Float32Array(n * 2)
  for (let i = 0; i < n; i++) {
    for (let side = 0; side < 2; side++) {
      const slot = i * 2 + side
      if (i % 6 === 0) {
        prop[slot] = 1
        propX[slot] = 1.14
      } else if (random() < 0.05) {
        const kinds = GRASS_KINDS[zone[i]]
        const kind = kinds[Math.floor(random() * kinds.length)]
        prop[slot] = kind
        propX[slot] = kind === 4 ? 3 + random() * 3 : kind === 5 ? 1.25 + random() * 1.2 : 1.4 + random() * 2
      }
    }
  }
  return { prop, propX }
}

function pickHill(random: () => number, height: number) {
  if (random() < 0.45) return 0
  const up = height > 1800 ? -1 : height < -1200 ? 1 : random() < 0.5 ? -1 : 1
  return up * (8 + random() * 14) * SEG
}

/** One lap of the ring road: a flat start, bends and hills that get harsher, then back to level so it loops */
export function buildTrack(random: () => number): Track {
  const p: Parts = { curve: [], y: [0], zone: [] }
  addSection(p, [10, 110, 10], 0, 0, 0)
  while (p.curve.length < LAP - 170) {
    const hard = Math.min(1, p.curve.length / 1200)
    const zone = Math.floor(p.curve.length / 600) % 3
    const bend = random() < 0.28 ? 0 : (random() < 0.5 ? -1 : 1) * (1.2 + random() * (2.2 + 2.4 * hard))
    const lens: [number, number, number] = [20 + Math.floor(random() * 15), 25 + Math.floor(random() * 45), 20 + Math.floor(random() * 15)]
    addSection(p, lens, bend, pickHill(random, last(p.y)), zone)
    // An S-bend now and then: straight into the opposite bend
    if (bend !== 0 && random() < 0.25) addSection(p, [15, 20, 20], -bend * 0.9, 0, zone)
  }
  addSection(p, [40, 40, 40], 0, -last(p.y), 0)
  while (p.curve.length % 6) addSection(p, [0, 1, 0], 0, 0, 0)
  const n = p.curve.length
  const zone = Uint8Array.from(p.zone)
  return { n, curve: Float32Array.from(p.curve), y: Float32Array.from(p.y), zone, ...scatter(random, n, zone) }
}

/** Index into a loop, also for negative numbers */
export const wrap = (value: number, n: number) => ((value % n) + n) % n

export const GRASS = [['#2f6a3c', '#37783f'], ['#2a3a2f', '#323f35'], ['#6b6a45', '#76744c']]
export const ROAD_COLORS = ['#454a52', '#4c515a']
export const RUMBLE = ['#e8e8e0', '#d23b30']

export type CarLook = { body: string; roof: string; truck: boolean }
export const LOOKS: readonly CarLook[] = [
  { body: INK.blue, roof: '#2c6fb0', truck: false },
  { body: INK.yellow, roof: '#c9a92b', truck: false },
  { body: '#e8e8e0', roof: '#a9b4b8', truck: false },
  { body: INK.green, roof: '#2fa862', truck: false },
  { body: INK.purple, roof: '#8456cc', truck: false },
  { body: '#d8dfe2', roof: '#9aa7ad', truck: true },
  { body: INK.orange, roof: '#c9772a', truck: true },
]

/** A car seen from behind, `w` pixels wide, standing on y = `by` */
export function drawCarRear(ctx: CanvasRenderingContext2D, cx: number, by: number, w: number, look: CarLook, brake = false, lean = 0) {
  const h = look.truck ? w * 0.95 : w * 0.62
  const left = cx - w / 2
  rect(ctx, left - w * 0.05, by - h * 0.07, w * 1.1, h * 0.14, 'rgba(0,0,0,0.4)')
  if (look.truck) {
    rect(ctx, left, by - h, w, h * 0.86, look.body)
    rect(ctx, cx - w * 0.02, by - h, w * 0.04, h * 0.8, look.roof)
    rect(ctx, left, by - h * 0.2, w, h * 0.1, INK.black)
  } else {
    rect(ctx, left + w * 0.14 + lean, by - h, w * 0.72, h * 0.44, look.roof)
    rect(ctx, left + w * 0.22 + lean, by - h * 0.93, w * 0.56, h * 0.28, INK.night)
    rect(ctx, left, by - h * 0.64, w, h * 0.46, look.body)
  }
  rect(ctx, left + w * 0.02, by - h * 0.26, w * 0.2, h * 0.26, INK.black)
  rect(ctx, left + w * 0.78, by - h * 0.26, w * 0.2, h * 0.26, INK.black)
  const light = brake ? '#ff3030' : '#a02828'
  rect(ctx, left + w * 0.04, by - h * 0.56, w * 0.2, h * 0.12, light)
  rect(ctx, left + w * 0.76, by - h * 0.56, w * 0.2, h * 0.12, light)
  rect(ctx, cx - w * 0.1, by - h * 0.4, w * 0.2, h * 0.09, INK.white)
}

export function quad(ctx: CanvasRenderingContext2D, x1: number, y1: number, w1: number, x2: number, y2: number, w2: number, color: string) {
  ctx.fillStyle = color
  ctx.beginPath()
  ctx.moveTo(x1 - w1, y1)
  ctx.lineTo(x2 - w2, y2)
  ctx.lineTo(x2 + w2, y2)
  ctx.lineTo(x1 + w1, y1)
  ctx.closePath()
  ctx.fill()
}

function triangle(ctx: CanvasRenderingContext2D, x1: number, y1: number, x2: number, y2: number, x3: number, y3: number, color: string) {
  ctx.fillStyle = color
  ctx.beginPath()
  ctx.moveTo(x1, y1)
  ctx.lineTo(x2, y2)
  ctx.lineTo(x3, y3)
  ctx.closePath()
  ctx.fill()
}

const SKY = ['#16264a', '#26386b', '#4d4b86', '#9b6a8f', '#e0808a', '#ffb472']
const FAR = [30, 46, 24, 58, 38, 28, 50, 34, 22, 44, 56, 30, 40, 26, 52, 36]
const NEAR = [16, 26, 12, 30, 20, 14, 28, 18]

function ridge(ctx: CanvasRenderingContext2D, heights: number[], spacing: number, scroll: number, color: string, snow: string | null) {
  const period = heights.length * spacing
  heights.forEach((h, k) => {
    const x = wrap(k * spacing - scroll, period) - spacing
    if (x > FIELD.w + spacing) return
    triangle(ctx, x - spacing * 0.9, HORIZON, x, HORIZON - h, x + spacing * 0.9, HORIZON, color)
    if (snow) triangle(ctx, x - spacing * 0.27, HORIZON - h * 0.72, x, HORIZON - h, x + spacing * 0.27, HORIZON - h * 0.72, snow)
  })
}

/** Midnight-sun sky with two ridges of mountains that slide as the road bends */
export function drawSky(ctx: CanvasRenderingContext2D, scroll: number) {
  const band = HORIZON / SKY.length
  SKY.forEach((color, k) => rect(ctx, 0, k * band, FIELD.w, band + 1, color))
  rect(ctx, 214 - scroll * 0.1, HORIZON - 34, 22, 22, '#ffe9a8')
  rect(ctx, 218 - scroll * 0.1, HORIZON - 30, 14, 14, '#fff6d6')
  ridge(ctx, FAR, 44, scroll * 0.35, '#5a5a8c', '#e6eef8')
  ridge(ctx, NEAR, 52, scroll * 0.8, '#2f3a56', null)
  rect(ctx, 0, HORIZON - 2, FIELD.w, 3, '#2f3a56')
}

const blob = (ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, color: string) => rect(ctx, x - w / 2, y - h, w, h, color)

/** Roadside things; `u` is how many pixels one world unit is at this distance */
export function drawProp(ctx: CanvasRenderingContext2D, kind: number, x: number, y: number, u: number) {
  if (kind === 1) {
    blob(ctx, x, y, Math.max(1, 34 * u), 260 * u, '#f2f2e6')
    blob(ctx, x, y - 195 * u, Math.max(1, 34 * u), 65 * u, '#e03c31')
  } else if (kind === 2) {
    rect(ctx, x - 100 * u, y - 60 * u, 30 * u, 60 * u, INK.black)
    rect(ctx, x + 60 * u, y - 60 * u, 30 * u, 60 * u, INK.black)
    blob(ctx, x, y - 50 * u, 230 * u, 120 * u, '#ece8dc')
    blob(ctx, x + 130 * u, y - 90 * u, 80 * u, 80 * u, '#2a2a2a')
  } else if (kind === 3) {
    triangle(ctx, x - 230 * u, y, x - 40 * u, y - 270 * u, x + 240 * u, y, '#3a3f46')
    triangle(ctx, x - 40 * u, y - 270 * u, x + 60 * u, y - 140 * u, x - 90 * u, y - 110 * u, '#59606b')
  } else if (kind === 4) {
    blob(ctx, x, y, 700 * u, 330 * u, '#e8e4da')
    triangle(ctx, x - 420 * u, y - 330 * u, x, y - 600 * u, x + 420 * u, y - 330 * u, '#b8382e')
    blob(ctx, x, y, 110 * u, 190 * u, '#5a3a28')
  } else if (kind === 5) {
    blob(ctx, x, y, 260 * u, 90 * u, '#2e5b32')
    blob(ctx, x - 70 * u, y - 60 * u, 90 * u, 160 * u, INK.purple)
    blob(ctx, x + 40 * u, y - 50 * u, 90 * u, 200 * u, '#8f5fd8')
    blob(ctx, x + 100 * u, y - 40 * u, 70 * u, 110 * u, INK.pink)
  }
}

/** The checkpoint arch over the road; `w` is the road's half-width in pixels where it stands */
export function drawGate(ctx: CanvasRenderingContext2D, x: number, y: number, w: number) {
  const u = w / ROAD
  const height = 900 * u
  rect(ctx, x - w * 1.12, y - height, 56 * u, height, INK.white)
  rect(ctx, x + w * 1.12 - 56 * u, y - height, 56 * u, height, INK.white)
  for (let k = 0; k < 16; k++) rect(ctx, x - w * 1.12 + (k * w * 2.24) / 16, y - height, (w * 2.24) / 16, 120 * u, k % 2 ? INK.black : INK.yellow)
}

/** Streaks flying out from the horizon: the faster, the more and the longer */
export function drawSpeed(ctx: CanvasRenderingContext2D, pct: number, clock: number) {
  if (pct < 0.6) return
  for (let k = 0; k < 14; k++) {
    const angle = k * 2.399 + 0.4
    const phase = (clock * (1.6 + pct) + k / 14) % 1
    const c = Math.cos(angle)
    const s = Math.abs(Math.sin(angle)) * 0.6 + 0.2
    const r1 = 70 + phase * 190
    const r2 = r1 + 8 + phase * 40 * pct
    line(ctx, FIELD.w / 2 + c * r1, 116 + s * r1 * 0.9, FIELD.w / 2 + c * r2, 116 + s * r2 * 0.9, 'rgba(230,247,251,0.22)', 1)
  }
}

export type Hud = { time: number; score: number; kmh: number; clock: number; pop: { text: string; life: number } }

/** A thin strip along the top, plus the message that pops up over the road */
export function drawHud(ctx: CanvasRenderingContext2D, hud: Hud) {
  const mid = FIELD.w / 2
  rect(ctx, 0, 0, FIELD.w, 14, 'rgba(5,8,11,0.78)')
  const low = hud.time < 8 && Math.floor(hud.clock * 4) % 2 === 0
  text(ctx, `TIME ${Math.ceil(hud.time)}`, 6, 8, low ? INK.red : INK.yellow, 10, 'left')
  text(ctx, `${hud.score} m`, mid, 8, INK.white, 10)
  text(ctx, `${hud.kmh} km/h`, FIELD.w - 6, 8, INK.green, 10, 'right')
  if (hud.pop.life <= 0) return
  const size = hud.pop.life > 1.4 ? 20 : 16
  text(ctx, hud.pop.text, mid + 1, 51, INK.black, size)
  text(ctx, hud.pop.text, mid, 50, INK.white, size)
}

import { INK, clamp, rect, sprite, text } from './draw'
import { FIELD, TICK } from './game'

export const HUD_H = 12
export const COLS = 9
export const CELL_W = 26
export const CELL_H = 18
export const ALIEN_W = 20
export const ALIEN_H = 14
export const SHIP_Y = 210

/** Which sprite each row wears, and what it pays */
export const ROW_TYPE = [0, 1, 1, 2, 2] as const
export const TYPE_POINTS = [30, 20, 10] as const
export const ALIEN_COLORS = [INK.pink, INK.blue, INK.green] as const

/** Two frames per kind; the march flips between them */
const ALIEN_ART: readonly (readonly (readonly string[])[])[] = [
  [
    ['...xxxx...', '..xxxxxx..', '.xxxxxxxx.', '.xx.xx.xx.', '.xxxxxxxx.', '..x.xx.x..', '.x..xx..x.'],
    ['...xxxx...', '..xxxxxx..', '.xxxxxxxx.', '.xx.xx.xx.', '.xxxxxxxx.', '.x.x..x.x.', 'x.x....x.x'],
  ],
  [
    ['..x....x..', '...x..x...', '..xxxxxx..', '.xx.xx.xx.', 'xxxxxxxxxx', 'x.xxxxxx.x', 'x.x....x.x'],
    ['..x....x..', 'x..x..x..x', 'x.xxxxxx.x', 'xxx.xx.xxx', 'xxxxxxxxxx', '.xxxxxxxx.', '..x....x..'],
  ],
  [
    ['..xxxxxx..', '.xxxxxxxx.', 'xxxxxxxxxx', 'xxx.xx.xxx', 'xxxxxxxxxx', '..xx..xx..', '.xx.xx.xx.'],
    ['..xxxxxx..', '.xxxxxxxx.', 'xxxxxxxxxx', 'xxx.xx.xxx', 'xxxxxxxxxx', '.xx.xx.xx.', 'xx......xx'],
  ],
]
const SHIP_ART = ['....x....', '...xxx...', '...xxx...', '.xxxxxxx.', 'xxxxxxxxx', 'xxxxxxxxx']
const SAUCER_ART = ['....xxxx....', '..xxxxxxxx..', '.xxxxxxxxxx.', 'xx.xx.xx.xx.', '..x......x..']

export const SAUCER_W = 24
export const SAUCER_Y = 15

export function drawAlien(ctx: CanvasRenderingContext2D, type: number, frame: number, x: number, y: number, pixel = 2) {
  sprite(ctx, ALIEN_ART[type][frame], { x: ALIEN_COLORS[type] }, x, y, pixel)
}

export function drawShip(ctx: CanvasRenderingContext2D, x: number, y: number, pixel = 2, color: string = INK.white) {
  sprite(ctx, SHIP_ART, { x: color }, x - 4.5 * pixel, y, pixel)
}

export function drawSaucer(ctx: CanvasRenderingContext2D, x: number, y: number) {
  sprite(ctx, SAUCER_ART, { x: INK.red }, x, y, 2)
  rect(ctx, x + 6, y + 4, 2, 2, INK.yellow)
  rect(ctx, x + 11, y + 4, 2, 2, INK.yellow)
  rect(ctx, x + 16, y + 4, 2, 2, INK.yellow)
}

/** A squiggle that wriggles as it falls */
export function drawBomb(ctx: CanvasRenderingContext2D, x: number, y: number) {
  const wiggle = Math.floor(y / 4) % 2 ? 1 : -1
  rect(ctx, x - 1 + wiggle, y, 2, 3, INK.orange)
  rect(ctx, x - 1 - wiggle, y + 3, 2, 3, INK.yellow)
}

/** Thin strip across the top, so score and lives never cover the play */
export function drawHud(ctx: CanvasRenderingContext2D, score: number, wave: number, lives: number) {
  rect(ctx, 0, 0, FIELD.w, HUD_H, INK.black)
  rect(ctx, 0, HUD_H, FIELD.w, 1, INK.slate)
  text(ctx, `SCORE ${score}`, 6, 6, INK.white, 9, 'left')
  text(ctx, `WAVE ${wave}`, FIELD.w / 2, 6, INK.grey, 9)
  for (let i = 0; i < lives; i++) drawShip(ctx, FIELD.w - 14 - i * 14, 3, 1, INK.green)
}

/** Four bunkers, each a grid of 2-unit cells that bombs and bullets bite chunks out of */
const SHIELDS = 4
const SH_W = 18
const SH_H = 9
const SH_TOP = 176
const SH_C0 = 40
const SH_GAP = 80
export const SHIELD_TOP = SH_TOP

const inShape = (cx: number, cy: number) => {
  const corner = cy < 3 && (cx < 3 - cy || cx > SH_W - 1 - (3 - cy))
  const notch = cy >= 6 && cx >= 6 && cx <= 11
  return !corner && !notch
}

export class Shields {
  private cells = new Uint8Array(SHIELDS * SH_W * SH_H)

  constructor() {
    this.reset()
  }

  reset() {
    for (let i = 0; i < this.cells.length; i++) this.cells[i] = inShape(i % SH_W, Math.floor(i / SH_W) % SH_H) ? 1 : 0
  }

  private index(x: number, y: number) {
    const s = Math.round((x - SH_C0) / SH_GAP)
    if (s < 0 || s >= SHIELDS) return -1
    const cx = Math.floor((x - (SH_C0 + s * SH_GAP - SH_W)) / 2)
    const cy = Math.floor((y - SH_TOP) / 2)
    if (cx < 0 || cx >= SH_W || cy < 0 || cy >= SH_H) return -1
    return (s * SH_H + cy) * SH_W + cx
  }

  solid(x: number, y: number) {
    const i = this.index(x, y)
    return i >= 0 && this.cells[i] === 1
  }

  /** First solid point on a vertical sweep from y0 to y1 (fast shots would hop over 2-unit cells), or -1 */
  crash(x: number, y0: number, y1: number) {
    const dir = y1 >= y0 ? 2 : -2
    const n = Math.ceil(Math.abs(y1 - y0) / 2)
    for (let i = 0; i <= n; i++) {
      const y = clamp(y0 + i * dir, Math.min(y0, y1), Math.max(y0, y1))
      if (this.solid(x, y)) return y
    }
    return -1
  }

  /** A ragged bite: a sure core, and a fringe that comes and goes */
  erode(x: number, y: number, random: () => number) {
    for (let dy = -3; dy <= 3; dy++) {
      for (let dx = -3; dx <= 3; dx++) {
        const d2 = dx * dx + dy * dy
        if (d2 <= 4 || (d2 <= 10 && random() < 0.55)) this.clear(x + dx * 2, y + dy * 2, 1, 1)
      }
    }
  }

  clear(x: number, y: number, w: number, h: number) {
    for (let wy = y; wy < y + h; wy += 2) {
      for (let wx = x; wx < x + w; wx += 2) {
        const i = this.index(wx, wy)
        if (i >= 0) this.cells[i] = 0
      }
    }
  }

  draw(ctx: CanvasRenderingContext2D) {
    for (let s = 0; s < SHIELDS; s++) {
      const left = SH_C0 + s * SH_GAP - SH_W
      for (let cy = 0; cy < SH_H; cy++) {
        let start = -1
        for (let cx = 0; cx <= SH_W; cx++) {
          const on = cx < SH_W && this.cells[(s * SH_H + cy) * SH_W + cx] === 1
          if (on && start < 0) start = cx
          if (!on && start >= 0) {
            rect(ctx, left + start * 2, SH_TOP + cy * 2, (cx - start) * 2, 2, INK.green)
            start = -1
          }
        }
      }
    }
  }
}

/** A fixed pool of sparks, so a big explosion allocates nothing */
const POOL = 96
export class Sparks {
  private x = new Float32Array(POOL)
  private y = new Float32Array(POOL)
  private vx = new Float32Array(POOL)
  private vy = new Float32Array(POOL)
  private life = new Float32Array(POOL)
  private span = new Float32Array(POOL)
  private color: string[] = Array.from({ length: POOL }, () => INK.white)

  burst(x: number, y: number, color: string, count: number, speed: number, random: () => number) {
    let left = count
    for (let i = 0; i < POOL && left > 0; i++) {
      if (this.life[i] > 0) continue
      const a = random() * Math.PI * 2
      const v = speed * (0.3 + random() * 0.7)
      this.x[i] = x
      this.y[i] = y
      this.vx[i] = Math.cos(a) * v
      this.vy[i] = Math.sin(a) * v
      this.span[i] = this.life[i] = 0.25 + random() * 0.45
      this.color[i] = color
      left -= 1
    }
  }

  update() {
    for (let i = 0; i < POOL; i++) {
      if (this.life[i] <= 0) continue
      this.life[i] -= TICK
      this.x[i] += this.vx[i] * TICK
      this.y[i] += this.vy[i] * TICK
      this.vy[i] += 90 * TICK
    }
  }

  draw(ctx: CanvasRenderingContext2D) {
    for (let i = 0; i < POOL; i++) {
      if (this.life[i] <= 0) continue
      const size = 1 + 2 * (this.life[i] / this.span[i])
      rect(ctx, this.x[i] - size / 2, this.y[i] - size / 2, size, size, this.color[i])
    }
  }
}

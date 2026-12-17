import { INK, rect } from './draw'
import { TICK } from './game'

export const COLS = 10
export const ROWS = 8
export const MINES = 12
export const N = COLS * ROWS
export const CLOSED = 0
export const OPEN = 1
export const FLAG = 2
/** Board geometry on the 320 x 240 picture: a thin strip on top, the grid below */
export const CELL = 27
export const GX = 25
export const GY = 22
export const SAFE_CELLS = N - MINES

const NEIGHBOURS: readonly (readonly number[])[] = Array.from({ length: N }, (_, i) => {
  const [x, y] = [i % COLS, Math.floor(i / COLS)]
  const out: number[] = []
  for (let dy = -1; dy <= 1; dy++) {
    for (let dx = -1; dx <= 1; dx++) {
      const [nx, ny] = [x + dx, y + dy]
      if ((dx || dy) && nx >= 0 && ny >= 0 && nx < COLS && ny < ROWS) out.push(ny * COLS + nx)
    }
  }
  return out
})

export const neighbours = (i: number) => NEIGHBOURS[i]

/** Faster digs earn more; nothing after 150 s, so a patient player still scores above a reckless one */
export const timeBonus = (seconds: number) => Math.max(0, 150 - Math.floor(seconds))

/** The cell under a point of the picture, or -1 */
export function cellAt(x: number, y: number) {
  const [cx, cy] = [Math.floor((x - GX) / CELL), Math.floor((y - GY) / CELL)]
  return cx < 0 || cy < 0 || cx >= COLS || cy >= ROWS ? -1 : cy * COLS + cx
}

/** What one dig uncovered. `depth` is how far each cell is from the dig, for the ripple. */
export type Reveal = { cells: number[]; depth: number[]; hit: number }

export class Board {
  readonly mine = new Uint8Array(N)
  readonly count = new Uint8Array(N)
  readonly state = new Uint8Array(N)
  placed = false
  opened = 0
  flags = 0

  /** Mines go down on the first dig, never on that cell or next to it, so the first dig always opens a patch */
  place(safe: number, random: () => number) {
    const spots: number[] = []
    for (let i = 0; i < N; i++) if (i !== safe && !NEIGHBOURS[safe].includes(i)) spots.push(i)
    for (let k = 0; k < MINES; k++) {
      const j = k + Math.floor(random() * (spots.length - k))
      ;[spots[k], spots[j]] = [spots[j], spots[k]]
      this.mine[spots[k]] = 1
    }
    for (let i = 0; i < N; i++) this.count[i] = NEIGHBOURS[i].filter((n) => this.mine[n]).length
    this.placed = true
  }

  get won() {
    return this.opened === SAFE_CELLS
  }

  toggleFlag(i: number) {
    if (this.state[i] === OPEN) return
    const flagged = this.state[i] === FLAG
    this.state[i] = flagged ? CLOSED : FLAG
    this.flags += flagged ? -1 : 1
  }

  dig(i: number): Reveal {
    const out: Reveal = { cells: [], depth: [], hit: -1 }
    this.uncover(i, out)
    return out
  }

  /** Digging a number that already has its flags opens every other neighbour; a wrong flag costs the game */
  chord(i: number): Reveal {
    const out: Reveal = { cells: [], depth: [], hit: -1 }
    const around = NEIGHBOURS[i]
    if (this.state[i] !== OPEN || this.count[i] === 0) return out
    if (around.filter((n) => this.state[n] === FLAG).length !== this.count[i]) return out
    around.forEach((n) => this.uncover(n, out))
    return out
  }

  private uncover(i: number, out: Reveal) {
    if (this.state[i] !== CLOSED) return
    this.state[i] = OPEN
    if (this.mine[i]) {
      if (out.hit < 0) out.hit = i
      return
    }
    const base = out.cells.length
    this.take(i, 0, out)
    for (let q = base; q < out.cells.length; q++) {
      const c = out.cells[q]
      if (this.count[c] === 0) NEIGHBOURS[c].forEach((n) => this.state[n] === CLOSED && this.take(n, out.depth[q] + 1, out))
    }
  }

  private take(i: number, depth: number, out: Reveal) {
    this.state[i] = OPEN
    this.opened += 1
    out.cells.push(i)
    out.depth.push(depth)
  }
}

const POOL = 96

/** Sparks in a fixed pool: nothing is allocated while playing */
export class Particles {
  private px = new Float32Array(POOL)
  private py = new Float32Array(POOL)
  private vx = new Float32Array(POOL)
  private vy = new Float32Array(POOL)
  private life = new Float32Array(POOL)
  private colour: string[] = new Array<string>(POOL).fill(INK.white)
  private head = 0

  emit(x: number, y: number, n: number, colours: readonly string[], speed: number, random: () => number) {
    for (let k = 0; k < n; k++) {
      const i = this.head
      this.head = (this.head + 1) % POOL
      const [angle, s] = [random() * Math.PI * 2, speed * (0.4 + random() * 0.6)]
      this.px[i] = x
      this.py[i] = y
      this.vx[i] = Math.cos(angle) * s
      this.vy[i] = Math.sin(angle) * s - speed * 0.25
      this.life[i] = 0.35 + random() * 0.35
      this.colour[i] = colours[Math.floor(random() * colours.length)]
    }
  }

  step() {
    for (let i = 0; i < POOL; i++) {
      if (this.life[i] <= 0) continue
      this.life[i] -= TICK
      this.px[i] += this.vx[i] * TICK
      this.py[i] += this.vy[i] * TICK
      this.vy[i] += 320 * TICK
    }
  }

  draw(ctx: CanvasRenderingContext2D) {
    for (let i = 0; i < POOL; i++) {
      if (this.life[i] <= 0) continue
      ctx.globalAlpha = Math.min(1, this.life[i] * 4)
      rect(ctx, this.px[i] - 1.5, this.py[i] - 1.5, 3, 3, this.colour[i])
    }
    ctx.globalAlpha = 1
  }
}

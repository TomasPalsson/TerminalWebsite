import { INK, rect } from './draw'
import { TICK } from './game'

export const W = 10
export const H = 20
export const CELL = 11
/** Where the well sits on the television */
export const BX = 105
export const BY = 14

export type Cell = readonly [number, number]
export type Piece = { kind: number; cells: readonly Cell[]; n: number; x: number; y: number }

/** I O T S Z J L, each in the box it turns inside */
const SHAPES: { n: number; cells: Cell[] }[] = [
  { n: 4, cells: [[0, 1], [1, 1], [2, 1], [3, 1]] },
  { n: 2, cells: [[0, 0], [1, 0], [0, 1], [1, 1]] },
  { n: 3, cells: [[1, 0], [0, 1], [1, 1], [2, 1]] },
  { n: 3, cells: [[1, 0], [2, 0], [0, 1], [1, 1]] },
  { n: 3, cells: [[0, 0], [1, 0], [1, 1], [2, 1]] },
  { n: 3, cells: [[0, 0], [0, 1], [1, 1], [2, 1]] },
  { n: 3, cells: [[2, 0], [0, 1], [1, 1], [2, 1]] },
]
export const COLORS = [INK.blue, INK.yellow, INK.purple, INK.green, INK.red, INK.pink, INK.orange]

export function newPiece(kind: number): Piece {
  const { n, cells } = SHAPES[kind]
  // The I lies in its box's second row, so it starts one higher to show on the top row
  return { kind, cells, n, x: Math.floor((W - n) / 2), y: kind === 0 ? -1 : 0 }
}

/** Cells above the well count as free, so a piece can turn while still peeking out of the top */
export function fits(grid: Uint8Array, cells: readonly Cell[], x: number, y: number): boolean {
  return cells.every(([cx, cy]) => {
    const [gx, gy] = [cx + x, cy + y]
    if (gx < 0 || gx >= W || gy >= H) return false
    return gy < 0 || grid[gy * W + gx] === 0
  })
}

const KICKS: Cell[] = [[0, 0], [-1, 0], [1, 0], [-2, 0], [2, 0], [0, -1]]

/** The piece turned clockwise and nudged clear of walls and stacks; null when it cannot turn */
export function turned(grid: Uint8Array, piece: Piece): Piece | null {
  if (piece.kind === 1) return null
  const cells = piece.cells.map(([x, y]): Cell => [piece.n - 1 - y, x])
  const kick = KICKS.find(([dx, dy]) => fits(grid, cells, piece.x + dx, piece.y + dy))
  return kick ? { ...piece, cells, x: piece.x + kick[0], y: piece.y + kick[1] } : null
}

export function landingY(grid: Uint8Array, piece: Piece): number {
  let y = piece.y
  while (fits(grid, piece.cells, piece.x, y + 1)) y += 1
  return y
}

export function fullRows(grid: Uint8Array): number[] {
  const rows: number[] = []
  for (let r = 0; r < H; r++) if (grid.subarray(r * W, r * W + W).every(Boolean)) rows.push(r)
  return rows
}

/** Removes the rows (top to bottom) and lets everything above fall */
export function collapse(grid: Uint8Array, rows: readonly number[]) {
  rows.forEach((r) => {
    grid.copyWithin(W, 0, r * W)
    grid.fill(0, 0, W)
  })
}

/** Every piece once, in random order, so droughts stay short */
export function shuffledBag(random: () => number): number[] {
  const bag = [0, 1, 2, 3, 4, 5, 6]
  for (let i = bag.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1))
    ;[bag[i], bag[j]] = [bag[j], bag[i]]
  }
  return bag
}

export const levelOf = (lines: number) => 1 + Math.floor(lines / 10)
/** Seconds per row: a fifth quicker every level, never quicker than a human can follow */
export const fallEvery = (level: number) => Math.max(0.05, 0.75 * Math.pow(0.8, level - 1))

/** One lit square with a bevel, `size` wide at pixel (px, py) */
export function block(ctx: CanvasRenderingContext2D, px: number, py: number, color: string, size = CELL) {
  rect(ctx, px, py, size, size, color)
  rect(ctx, px, py, size, 1, 'rgba(255,255,255,0.55)')
  rect(ctx, px, py, 1, size, 'rgba(255,255,255,0.3)')
  rect(ctx, px, py + size - 1, size, 1, 'rgba(0,0,0,0.4)')
  rect(ctx, px + size - 1, py, 1, size, 'rgba(0,0,0,0.3)')
}

type Spark = { x: number; y: number; vx: number; vy: number; life: number; max: number; color: string; size: number }

/** A fixed pool of confetti; the oldest is reused when it runs out */
export class Sparks {
  private items: Spark[] = Array.from({ length: 120 }, () => ({ x: 0, y: 0, vx: 0, vy: 0, life: 0, max: 1, color: '', size: 2 }))
  private next = 0

  burst(x: number, y: number, color: string, count: number, speed: number, random: () => number) {
    for (let i = 0; i < count; i++) {
      const s = this.items[this.next]
      this.next = (this.next + 1) % this.items.length
      const angle = random() * Math.PI * 2
      const v = speed * (0.4 + random() * 0.6)
      Object.assign(s, { x, y, vx: Math.cos(angle) * v, vy: Math.sin(angle) * v - speed * 0.3, life: 0.35 + random() * 0.35, color, size: random() < 0.4 ? 3 : 2 })
      s.max = s.life
    }
  }

  update() {
    this.items.forEach((s) => {
      if (s.life <= 0) return
      s.life -= TICK
      s.vy += 300 * TICK
      s.x += s.vx * TICK
      s.y += s.vy * TICK
    })
  }

  draw(ctx: CanvasRenderingContext2D) {
    this.items.forEach((s) => {
      if (s.life <= 0) return
      ctx.globalAlpha = Math.min(1, (s.life / s.max) * 1.5)
      rect(ctx, s.x, s.y, s.size, s.size, s.color)
    })
    ctx.globalAlpha = 1
  }
}

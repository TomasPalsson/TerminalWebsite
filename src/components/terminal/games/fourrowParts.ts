import { FIELD } from './game'

export const COLS = 7
export const ROWS = 6
export const CELL = 28
/** Top left of the grid, centred; the strip above and the message line below stay clear */
export const BOARD = { x: (FIELD.w - COLS * CELL) / 2, y: 44 }

export const NONE = 0
export const YOU = 1
export const TV = 2
export type Side = typeof YOU | typeof TV
export type Board = Int8Array

export const newBoard = (): Board => new Int8Array(COLS * ROWS)
export const other = (who: Side): Side => (who === YOU ? TV : YOU)
export const cellX = (col: number) => BOARD.x + col * CELL + CELL / 2
export const cellY = (row: number) => BOARD.y + row * CELL + CELL / 2

/** The row a disc dropped in `col` lands on, or -1 when the column is full */
export function dropRow(b: Board, col: number): number {
  for (let r = ROWS - 1; r >= 0; r--) if (!b[r * COLS + col]) return r
  return -1
}

export const isFull = (b: Board) => b.every((v) => v !== NONE)

const DIRS = [[1, 0], [0, 1], [1, 1], [1, -1]] as const
const inside = (r: number, c: number) => r >= 0 && r < ROWS && c >= 0 && c < COLS

/** Length of the run through (r, c) along one direction, both ways */
function run(b: Board, r: number, c: number, dr: number, dc: number): number {
  const who = b[r * COLS + c]
  let n = 1
  for (let k = 1; inside(r + dr * k, c + dc * k) && b[(r + dr * k) * COLS + c + dc * k] === who; k++) n++
  for (let k = 1; inside(r - dr * k, c - dc * k) && b[(r - dr * k) * COLS + c - dc * k] === who; k++) n++
  return n
}

/** Did the disc just placed at (r, c) make four? Allocation free, for the search. */
export function connects(b: Board, r: number, c: number): boolean {
  return DIRS.some(([dr, dc]) => run(b, r, c, dr, dc) >= 4)
}

/** The cells of the four (or more) through (r, c), for the flash; null when there is none */
export function winLine(b: Board, r: number, c: number): number[] | null {
  const who = b[r * COLS + c]
  for (const [dr, dc] of DIRS) {
    if (run(b, r, c, dr, dc) < 4) continue
    const cells = [r * COLS + c]
    for (const s of [1, -1]) {
      for (let k = 1; inside(r + s * dr * k, c + s * dc * k) && b[(r + s * dr * k) * COLS + c + s * dc * k] === who; k++) cells.push((r + s * dr * k) * COLS + c + s * dc * k)
    }
    return cells
  }
  return null
}

/** Every line of four cells on the board, as flat indices: 69 windows */
const WINDOWS: number[] = (() => {
  const all: number[] = []
  for (let r = 0; r < ROWS; r++) {
    for (let c = 0; c < COLS; c++) {
      for (const [dr, dc] of DIRS) {
        if (!inside(r + dr * 3, c + dc * 3)) continue
        for (let k = 0; k < 4; k++) all.push((r + dr * k) * COLS + c + dc * k)
      }
    }
  }
  return all
})()

const WIN = 100000
const WINDOW_VALUE = [0, 0, 2, 6]

/** How good the board looks for `me`: open threes and twos, and the middle column */
export function evaluate(b: Board, me: Side): number {
  const foe = other(me)
  let total = 0
  for (let i = 0; i < WINDOWS.length; i += 4) {
    let mine = 0
    let theirs = 0
    for (let k = 0; k < 4; k++) {
      const v = b[WINDOWS[i + k]]
      if (v === me) mine++
      else if (v === foe) theirs++
    }
    if (mine && !theirs) total += WINDOW_VALUE[mine]
    else if (theirs && !mine) total -= WINDOW_VALUE[theirs] + (theirs === 3 ? 1 : 0)
  }
  for (let r = 0; r < ROWS; r++) {
    const v = b[r * COLS + 3]
    if (v === me) total += 3
    else if (v === foe) total -= 3
  }
  return total
}

const ORDER = [3, 2, 4, 1, 5, 0, 6]

type Budget = { nodes: number; cap: number; out: boolean }

/** Negamax with alpha-beta: the value for `who`, who is to move. Gives up quietly when the budget runs out. */
function negamax(b: Board, who: Side, depth: number, alpha: number, beta: number, budget: Budget): number {
  budget.nodes++
  if (budget.nodes > budget.cap) {
    budget.out = true
    return 0
  }
  let best = -WIN * 2
  let moved = false
  for (const c of ORDER) {
    const r = dropRow(b, c)
    if (r < 0) continue
    moved = true
    b[r * COLS + c] = who
    // A quicker win is worth more, a slower loss less
    const v = connects(b, r, c) ? WIN + depth : depth > 1 ? -negamax(b, other(who), depth - 1, -beta, -Math.max(alpha, best), budget) : evaluate(b, who)
    b[r * COLS + c] = NONE
    if (budget.out) return 0
    if (v > best) best = v
    if (best >= beta) break
  }
  return moved ? best : 0
}

export type Level = { depth: number; blunder: number }
/** The television gets sharper with each game of the match */
export const LEVELS: readonly Level[] = [
  { depth: 3, blunder: 0.22 },
  { depth: 5, blunder: 0.07 },
  { depth: 9, blunder: 0 },
]
/** About 10 ms of searching on a slow machine; the search stops at this many positions instead of reading a clock */
export const NODE_CAP = 9000

export type Pick = { col: number; nodes: number; depth: number }

/** Takes a win if one is there, may slip (by level), else searches deeper and deeper until the budget is spent */
export function chooseMove(b: Board, who: Side, level: Level, random: () => number, cap = NODE_CAP): Pick {
  const open = ORDER.filter((c) => dropRow(b, c) >= 0)
  for (const c of open) {
    const r = dropRow(b, c)
    b[r * COLS + c] = who
    const wins = connects(b, r, c)
    b[r * COLS + c] = NONE
    if (wins) return { col: c, nodes: 1, depth: 1 }
  }
  if (random() < level.blunder) return { col: open[Math.floor(random() * open.length)], nodes: 0, depth: 0 }
  const budget: Budget = { nodes: 0, cap, out: false }
  let pick = open[0]
  let reached = 0
  for (let depth = 1; depth <= level.depth && !budget.out; depth++) {
    const found = searchRoot(b, who, depth, pick, random, budget)
    if (budget.out) break
    pick = found
    reached = depth
  }
  return { col: pick, nodes: budget.nodes, depth: reached }
}

/** One full-depth pass over the moves; equal best moves are picked between at random */
function searchRoot(b: Board, who: Side, depth: number, first: number, random: () => number, budget: Budget): number {
  const order = [first, ...ORDER.filter((c) => c !== first)]
  let best = -WIN * 2
  let tied: number[] = []
  for (const c of order) {
    const r = dropRow(b, c)
    if (r < 0) continue
    b[r * COLS + c] = who
    // The window starts just under the best so far, so a tie is still scored exactly
    const v = connects(b, r, c) ? WIN + depth : depth > 1 ? -negamax(b, other(who), depth - 1, -WIN * 3, -(best - 1), budget) : evaluate(b, who)
    b[r * COLS + c] = NONE
    if (budget.out) return first
    if (v > best) {
      best = v
      tied = [c]
    } else if (v === best) tied.push(c)
  }
  return tied[Math.floor(random() * tied.length)]
}

/** 500 for a won game and up to 360 more for winning it in few discs; four in a row takes at least four */
export const winScore = (discs: number) => 500 + Math.max(0, 22 - discs) * 20

/** Best of three: two wins settle it; after three games the one ahead wins, and a tie goes to the player */
export function matchVerdict(you: number, tv: number, played: number): 'won' | 'lost' | null {
  if (you >= 2) return 'won'
  if (tv >= 2) return 'lost'
  if (played >= 3) return tv > you ? 'lost' : 'won'
  return null
}

const POOL = 72

/** A fixed pool of sparks, so a burst costs no allocation */
export class Sparks {
  private x = new Float32Array(POOL)
  private y = new Float32Array(POOL)
  private vx = new Float32Array(POOL)
  private vy = new Float32Array(POOL)
  private life = new Float32Array(POOL)
  private color: string[] = Array.from({ length: POOL }, () => '')
  private next = 0

  burst(x: number, y: number, color: string, count: number, speed: number, random: () => number) {
    for (let i = 0; i < count; i++) {
      const k = this.next
      this.next = (this.next + 1) % POOL
      const angle = random() * Math.PI * 2
      const v = speed * (0.4 + random() * 0.6)
      this.x[k] = x
      this.y[k] = y
      this.vx[k] = Math.cos(angle) * v
      this.vy[k] = Math.sin(angle) * v - speed * 0.3
      this.life[k] = 0.35 + random() * 0.4
      this.color[k] = color
    }
  }

  update(dt: number) {
    for (let k = 0; k < POOL; k++) {
      if (this.life[k] <= 0) continue
      this.life[k] -= dt
      this.vy[k] += 420 * dt
      this.x[k] += this.vx[k] * dt
      this.y[k] += this.vy[k] * dt
    }
  }

  draw(ctx: CanvasRenderingContext2D) {
    for (let k = 0; k < POOL; k++) {
      if (this.life[k] <= 0) continue
      ctx.fillStyle = this.color[k]
      const s = this.life[k] > 0.2 ? 3 : 2
      ctx.fillRect(this.x[k] - s / 2, this.y[k] - s / 2, s, s)
    }
  }
}

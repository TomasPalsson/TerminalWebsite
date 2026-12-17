import { INK, rect } from './draw'
import { FIELD } from './game'

export const CELL = 8
/** The strip across the top holds the score; the arena is everything under it */
export const TOP = 16
export const COLS = FIELD.w / CELL
export const ROWS = (FIELD.h - TOP) / CELL
export const CELLS = COLS * ROWS

/** Headings clockwise from up, so a turn is one step either way round */
export type Dir = 0 | 1 | 2 | 3
export const DX = [0, 1, 0, -1]
export const DY = [-1, 0, 1, 0]
export const left = (d: Dir) => ((d + 3) % 4) as Dir
export const right = (d: Dir) => ((d + 1) % 4) as Dir
export const behind = (d: Dir) => ((d + 2) % 4) as Dir

type Cell = { x: number; y: number }
export type Spot = Cell & { dir: Dir }

/** Who has been through each cell: 0 nobody, otherwise a rider's number */
export class Grid {
  readonly owner = new Uint8Array(CELLS)

  clear() {
    this.owner.fill(0)
  }

  free(x: number, y: number) {
    return x >= 0 && y >= 0 && x < COLS && y < ROWS && this.owner[y * COLS + x] === 0
  }

  mark(x: number, y: number, who: number) {
    this.owner[y * COLS + x] = who
  }
}

/** Which riders crash on their next move: into a wall or a trail, or into the same cell as the other rider */
export function doomed(grid: Grid, movers: readonly Spot[]): boolean[] {
  const target = (s: Spot) => ({ x: s.x + DX[s.dir], y: s.y + DY[s.dir] })
  return movers.map((s, i) => {
    const at = target(s)
    const clash = movers.some((o, j) => j !== i && target(o).x === at.x && target(o).y === at.y)
    return clash || !grid.free(at.x, at.y)
  })
}

const claim = new Uint8Array(CELLS)
const queue = new Int16Array(CELLS)

/** Cells `me` reaches before `foe` does, minus the cells `foe` reaches first: how much of the arena is mine */
export function territory(grid: Grid, me: Cell, foe: Cell) {
  claim.fill(0)
  let head = 0
  let tail = 0
  // The foe goes first in the queue, because `me` has already spent a move getting here
  ;[foe, me].forEach((c, i) => {
    claim[c.y * COLS + c.x] = 2 - i
    queue[tail++] = c.y * COLS + c.x
  })
  let balance = 0
  while (head < tail) {
    const at = queue[head++]
    const who = claim[at]
    balance += who === 1 ? 1 : -1
    const x = at % COLS
    const y = (at - x) / COLS
    for (let d = 0; d < 4; d++) {
      const next = (y + DY[d]) * COLS + x + DX[d]
      if (!grid.free(x + DX[d], y + DY[d]) || claim[next]) continue
      claim[next] = who
      queue[tail++] = next
    }
  }
  return balance
}

/** The computer's slips: rarer every round */
const slip = (level: number) => Math.max(0.04, 0.12 - level * 0.02)

/** Which way the computer rider heads next: the move that leaves it the most room, now and then a bad one */
export function chooseTurn(grid: Grid, me: Spot, foe: Spot, level: number, random: () => number): Dir {
  const open = [me.dir, left(me.dir), right(me.dir)].filter((d) => grid.free(me.x + DX[d], me.y + DY[d]))
  if (open.length < 2) return open[0] ?? me.dir
  if (random() < slip(level)) return open[Math.floor(random() * open.length)]
  let best = open[0]
  let top = -Infinity
  open.forEach((d) => {
    const at = { x: me.x + DX[d], y: me.y + DY[d] }
    // Straight is a little better, so it does not zigzag; the noise keeps early rounds beatable
    let score = territory(grid, at, foe) + (d === me.dir ? 2 : 0) + (random() - 0.5) * (6 - level)
    // Sharing a cell with the foe means crashing together
    if (level > 0 && at.x === foe.x + DX[foe.dir] && at.y === foe.y + DY[foe.dir]) score -= 12
    if (score > top) [best, top] = [d, score]
  })
  return best
}

const SPARKS = 160

/** A ring of fixed slots, so a burst never allocates */
export class Sparks {
  private x = new Float32Array(SPARKS)
  private y = new Float32Array(SPARKS)
  private vx = new Float32Array(SPARKS)
  private vy = new Float32Array(SPARKS)
  private life = new Float32Array(SPARKS)
  private tint = new Uint8Array(SPARKS)
  private next = 0

  emit(x: number, y: number, vx: number, vy: number, life: number, tint: number) {
    const i = this.next
    this.next = (this.next + 1) % SPARKS
    ;[this.x[i], this.y[i], this.vx[i], this.vy[i], this.life[i], this.tint[i]] = [x, y, vx, vy, life, tint]
  }

  burst(x: number, y: number, count: number, speed: number, tint: number, random: () => number) {
    for (let n = 0; n < count; n++) {
      const angle = random() * Math.PI * 2
      const v = speed * (0.25 + random() * 0.75)
      this.emit(x, y, Math.cos(angle) * v, Math.sin(angle) * v, 0.35 + random() * 0.5, tint)
    }
  }

  update(dt: number) {
    for (let i = 0; i < SPARKS; i++) {
      if (this.life[i] <= 0) continue
      this.life[i] -= dt
      this.x[i] += this.vx[i] * dt
      this.y[i] += this.vy[i] * dt
      this.vx[i] *= 0.96
      this.vy[i] *= 0.96
    }
  }

  draw(ctx: CanvasRenderingContext2D, tints: readonly string[]) {
    for (let i = 0; i < SPARKS; i++) {
      if (this.life[i] <= 0) continue
      ctx.globalAlpha = Math.min(1, this.life[i] / 0.3)
      rect(ctx, this.x[i] - 1, this.y[i] - 1, 2, 2, tints[this.tint[i]])
    }
    ctx.globalAlpha = 1
  }
}

export const centre = (x: number, y: number) => ({ x: x * CELL + CELL / 2, y: TOP + y * CELL + CELL / 2 })

/** The floor: a faint grid inside glowing walls */
export function drawArena(ctx: CanvasRenderingContext2D) {
  rect(ctx, 0, TOP, FIELD.w, FIELD.h - TOP, INK.night)
  ctx.strokeStyle = '#12303d'
  ctx.lineWidth = 1
  ctx.beginPath()
  for (let x = 1; x < COLS; x++) {
    ctx.moveTo(x * CELL, TOP)
    ctx.lineTo(x * CELL, FIELD.h)
  }
  for (let y = 1; y < ROWS; y++) {
    ctx.moveTo(0, TOP + y * CELL)
    ctx.lineTo(FIELD.w, TOP + y * CELL)
  }
  ctx.stroke()
  ctx.globalAlpha = 0.35
  ctx.strokeStyle = INK.grey
  ctx.lineWidth = 6
  ctx.strokeRect(0, TOP, FIELD.w, FIELD.h - TOP)
  ctx.globalAlpha = 1
  ctx.strokeStyle = INK.white
  ctx.lineWidth = 2
  ctx.strokeRect(1, TOP + 1, FIELD.w - 2, FIELD.h - TOP - 2)
}

/** A glowing ribbon through every cell a rider has crossed; `blink` turns it white, for a crash */
export function drawTrail(ctx: CanvasRenderingContext2D, trail: Uint8Array, len: number, color: string, blink: boolean) {
  if (len < 1) return
  const layers = [
    { width: CELL, alpha: 0.2, color },
    { width: 5, alpha: 1, color },
    { width: 2, alpha: 0.75, color: INK.white },
  ]
  layers.forEach((layer) => {
    ctx.globalAlpha = layer.alpha
    ctx.strokeStyle = blink ? INK.white : layer.color
    ctx.lineWidth = layer.width
    ctx.lineCap = 'square'
    ctx.beginPath()
    const first = centre(trail[0], trail[1])
    ctx.moveTo(first.x, first.y)
    for (let i = 0; i < len; i++) {
      const at = centre(trail[i * 2], trail[i * 2 + 1])
      ctx.lineTo(at.x, at.y)
    }
    ctx.stroke()
  })
  ctx.globalAlpha = 1
}

export type StripInfo = { wins: readonly number[]; pop: readonly number[]; reserve: number; boosting: boolean; spent: boolean; score: number; time: number }

const pips = (ctx: CanvasRenderingContext2D, x: number, who: number, color: string, s: StripInfo) => {
  for (let i = 0; i < 3; i++) {
    const won = i < s.wins[who]
    const grow = won && i === s.wins[who] - 1 ? 1 + s.pop[who] * 0.8 : 1
    ctx.fillStyle = won ? color : INK.slate
    ctx.beginPath()
    ctx.arc(x + i * 11, 8, 3.5 * grow, 0, Math.PI * 2)
    ctx.fill()
  }
}

/** Rounds won, boost reserve and score, in a thin band above the arena */
export function drawStrip(ctx: CanvasRenderingContext2D, s: StripInfo, label: (v: string, x: number, c: string, align: CanvasTextAlign) => void) {
  rect(ctx, 0, 0, FIELD.w, TOP, INK.black)
  label('YOU', 4, INK.blue, 'left')
  pips(ctx, 34, 0, INK.blue, s)
  label('BOOST', 76, INK.grey, 'left')
  rect(ctx, 110, 4, 62, 8, INK.slate)
  const hot = s.boosting ? INK.white : s.spent ? INK.red : INK.blue
  rect(ctx, 111, 5, 60 * s.reserve, 6, s.spent && Math.floor(s.time * 8) % 2 ? INK.slate : hot)
  label(`SCORE ${s.score}`, 246, INK.white, 'right')
  pips(ctx, 262, 1, INK.orange, s)
  label('CPU', 316, INK.orange, 'right')
}

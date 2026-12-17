import { INK, disc, rect, text } from './draw'

export const COLS = 21
export const ROWS = 16
export const CELL = 14
/** The maze sits under a thin score strip and is centred sideways */
export const OX = 13
export const OY = 16
export const TUNNEL_ROW = 8

export type Dir = { x: number; y: number }
/** In the order a ghost breaks ties: up, left, down, right */
export const DIRS: readonly Dir[] = [{ x: 0, y: -1 }, { x: -1, y: 0 }, { x: 0, y: 1 }, { x: 1, y: 0 }]

// '#' wall, '.' dot, 'o' power pellet, ' ' bare floor, 'D' the ghosts' door. Each row is the left half
// plus the centre column; the right half is its mirror, so the maze is always fair.
const HALF = [
  '###########',
  '#o........#',
  '#.###.###.#',
  '#..........',
  '#.###.#.###',
  '#.....#....',
  '#...#.#....',
  '#####.#.##D',
  '     .#.#  ',
  '#####.#.###',
  '#..........',
  '#.###.#.###',
  '#o........ ',
  '#.##.###.##',
  '#..........',
  '###########',
]
export const LAYOUT: readonly string[] = HALF.map((row) => row + [...row.slice(0, -1)].reverse().join(''))

export const START: Dir = { x: 10, y: 12 }
export const EXIT: Dir = { x: 10, y: 6 }
export const HOME: Dir = { x: 10, y: 8 }
const WALL = 1
const DOOR = 2
const kinds = Uint8Array.from(LAYOUT.join(''), (c) => (c === '#' ? WALL : c === 'D' ? DOOR : 0))

/** Can something stand here? Past the side edges only the tunnel row goes on. Doors are for ghosts. */
export function walk(x: number, y: number, doors: boolean): boolean {
  if (y < 0 || y >= ROWS) return false
  if (x < 0 || x >= COLS) return y === TUNNEL_ROW
  const kind = kinds[y * COLS + x]
  return kind === 0 || (doors && kind === DOOR)
}

/** Steps to `from` over the floor; -1 where it cannot be reached */
export function field(from: Dir, doors: boolean): Int16Array {
  const out = new Int16Array(COLS * ROWS).fill(-1)
  const queue = [from]
  out[from.y * COLS + from.x] = 0
  for (let head = 0; head < queue.length; head++) {
    const c = queue[head]
    DIRS.forEach((d) => {
      const [x, y] = [c.x + d.x, c.y + d.y]
      if (x < 0 || x >= COLS || !walk(x, y, doors) || out[y * COLS + x] >= 0) return
      out[y * COLS + x] = out[c.y * COLS + c.x] + 1
      queue.push({ x, y })
    })
  }
  return out
}
export const EXIT_FIELD = field(EXIT, true)
export const HOME_FIELD = field(HOME, true)

/** A fresh board of dots (1) and pellets (2) */
export function freshDots(): Uint8Array {
  return Uint8Array.from(LAYOUT.join(''), (c) => (c === '.' ? 1 : c === 'o' ? 2 : 0))
}

/** Something that glides from cell to cell; (cx, cy) is the cell it left, `prog` how far it is towards the next */
export class Mover {
  dx = 0
  dy = 0
  prog = 0
  constructor(public cx: number, public cy: number) {}

  get x() { return this.cx + this.dx * this.prog }
  get y() { return this.cy + this.dy * this.prog }

  /** Moves `dist` cells; `decide` runs at each cell centre and may change dx, dy (zeros mean stop) */
  advance(dist: number, decide: () => void) {
    if (!this.dx && !this.dy) {
      decide()
      if (!this.dx && !this.dy) return
    }
    this.prog += dist
    while (this.prog >= 1) {
      this.prog -= 1
      this.cx += this.dx
      this.cy += this.dy
      // Off one edge of the tunnel, back in at the other
      if (this.cx < 0 || this.cx >= COLS) {
        this.cx = this.cx < 0 ? COLS : -1
        continue
      }
      decide()
      if (!this.dx && !this.dy) {
        this.prog = 0
        return
      }
    }
  }

  reverse() {
    if (!this.dx && !this.dy) return
    this.cx += this.dx
    this.cy += this.dy
    this.dx = -this.dx
    this.dy = -this.dy
    this.prog = 1 - this.prog
  }
}

/** What each ghost is after: 0 the chaser, 1 the ambusher, 2 the flanker, 3 the shy one */
export function ghostTarget(kind: number, scatter: boolean, ghost: Dir, prey: Dir, facing: Dir, chaser: Dir): Dir {
  const corner = [{ x: 19, y: 1 }, { x: 1, y: 1 }, { x: 19, y: 14 }, { x: 1, y: 14 }][kind]
  if (scatter) return corner
  if (kind === 1) return { x: prey.x + facing.x * 4, y: prey.y + facing.y * 4 }
  if (kind === 2) return { x: 2 * (prey.x + facing.x * 2) - chaser.x, y: 2 * (prey.y + facing.y * 2) - chaser.y }
  if (kind === 3 && Math.hypot(ghost.x - prey.x, ghost.y - prey.y) < 6) return corner
  return prey
}

export function levelRules(level: number) {
  const l = level - 1
  return {
    /** Cells per second */
    ghostSpeed: Math.min(6.9, 5.4 + 0.35 * l),
    fright: Math.max(2, 7 - 1.1 * l),
    scatter: Math.max(2, 7 - 1 * l),
    chase: Math.min(30, 14 + 3 * l),
    /** When each ghost leaves the pen */
    release: [0, 2, 5, 8].map((s) => s * Math.max(0.35, 1 - 0.15 * l)),
  }
}

export const ghostPoints = (chain: number) => 200 * 2 ** Math.min(3, chain)

/** Wall cells, and the edges where they meet the floor, worked out once */
const WALLS: number[] = []
const EDGES: number[] = []
kinds.forEach((kind, i) => {
  if (kind !== WALL) return
  const [x, y] = [i % COLS, Math.floor(i / COLS)]
  WALLS.push(x, y)
  const floor = (dx: number, dy: number) => y + dy >= 0 && y + dy < ROWS && x + dx >= 0 && x + dx < COLS && kinds[(y + dy) * COLS + x + dx] !== WALL
  if (floor(0, -1)) EDGES.push(x, y, x + 1, y)
  if (floor(0, 1)) EDGES.push(x, y + 1, x + 1, y + 1)
  if (floor(-1, 0)) EDGES.push(x, y, x, y + 1)
  if (floor(1, 0)) EDGES.push(x + 1, y, x + 1, y + 1)
})

export const cellX = (x: number) => OX + (x + 0.5) * CELL
export const cellY = (y: number) => OY + (y + 0.5) * CELL

export function drawWalls(ctx: CanvasRenderingContext2D, outline: string) {
  ctx.fillStyle = '#0a2236'
  ctx.beginPath()
  for (let i = 0; i < WALLS.length; i += 2) ctx.rect(OX + WALLS[i] * CELL, OY + WALLS[i + 1] * CELL, CELL, CELL)
  ctx.fill()
  ctx.strokeStyle = outline
  ctx.lineWidth = 2
  ctx.lineCap = 'square'
  ctx.beginPath()
  for (let i = 0; i < EDGES.length; i += 4) {
    ctx.moveTo(OX + EDGES[i] * CELL, OY + EDGES[i + 1] * CELL)
    ctx.lineTo(OX + EDGES[i + 2] * CELL, OY + EDGES[i + 3] * CELL)
  }
  ctx.stroke()
  rect(ctx, OX + EXIT.x * CELL, OY + (HOME.y - 1) * CELL + 5, CELL, 3, INK.pink)
}

export function drawDots(ctx: CanvasRenderingContext2D, dots: Uint8Array, time: number) {
  for (let i = 0; i < dots.length; i++) {
    if (!dots[i]) continue
    const [x, y] = [cellX(i % COLS), cellY(Math.floor(i / COLS))]
    if (dots[i] === 2) disc(ctx, x, y, 3.4 + Math.sin(time * 9) * 0.8, INK.white)
    else rect(ctx, x - 1, y - 1, 2, 2, '#ffe9b8')
  }
}

export function drawChomper(ctx: CanvasRenderingContext2D, x: number, y: number, facing: Dir, mouth: number, squash: number) {
  ctx.save()
  ctx.translate(x, y)
  ctx.rotate(Math.atan2(facing.y, facing.x))
  ctx.scale(1 + 0.35 * squash, 1 - 0.25 * squash)
  ctx.fillStyle = INK.green
  ctx.beginPath()
  ctx.moveTo(0, 0)
  ctx.arc(0, 0, 6.6, mouth, Math.PI * 2 - mouth)
  ctx.closePath()
  ctx.fill()
  disc(ctx, 1, -3, 1.3, INK.black)
  ctx.restore()
}

export type WispLook = { color: string; look: Dir; eyesOnly: boolean; scared: boolean; flash: boolean; feet: boolean }

export function drawWisp(ctx: CanvasRenderingContext2D, x: number, y: number, w: WispLook) {
  if (!w.eyesOnly) {
    ctx.fillStyle = w.scared ? (w.flash ? INK.white : INK.blue) : w.color
    ctx.beginPath()
    ctx.moveTo(x - 6, y + 6)
    ctx.lineTo(x - 6, y)
    ctx.arc(x, y, 6, Math.PI, 0)
    ctx.lineTo(x + 6, y + 6)
    const f = w.feet ? 1.6 : 0
    ;[[4, 4 + f], [2, 6], [0, 4 + f], [-2, 6], [-4, 4 + f]].forEach(([dx, dy]) => ctx.lineTo(x + dx, y + dy))
    ctx.closePath()
    ctx.fill()
  }
  if (w.scared && !w.eyesOnly) {
    const ink = w.flash ? INK.red : INK.white
    rect(ctx, x - 3, y - 2, 2, 2, ink)
    rect(ctx, x + 1, y - 2, 2, 2, ink)
    for (let i = 0; i < 4; i++) rect(ctx, x - 4 + i * 2, y + 2 + (i % 2), 2, 1, ink)
    return
  }
  ;[-2.6, 2.6].forEach((dx) => {
    disc(ctx, x + dx, y - 1.5, 2.3, INK.white)
    disc(ctx, x + dx + w.look.x * 1.1, y - 1.5 + w.look.y * 1.1, 1.1, INK.black)
  })
}

export function drawStrip(ctx: CanvasRenderingContext2D, score: number, level: number, lives: number) {
  rect(ctx, 0, 0, 320, OY, INK.black)
  rect(ctx, 0, OY - 1, 320, 1, INK.slate)
  text(ctx, `SCORE ${score}`, 6, 8, INK.white, 10, 'left')
  text(ctx, `LV ${level}`, 160, 8, INK.grey, 10)
  for (let i = 0; i < lives - 1; i++) drawChomper(ctx, 308 - i * 15, 8, { x: 1, y: 0 }, 0.5, 0)
}

/** A ring of sparks and a few score pop-ups, made once so the game never allocates while playing */
export class Effects {
  private spark = Array.from({ length: 96 }, () => ({ x: 0, y: 0, vx: 0, vy: 0, life: 0, color: '' as string }))
  private pops = Array.from({ length: 4 }, () => ({ x: 0, y: 0, life: 0, label: '' }))
  private next = 0
  private nextPop = 0

  burst(x: number, y: number, color: string, count: number, speed: number, random: () => number) {
    for (let i = 0; i < count; i++) {
      const s = this.spark[this.next++ % this.spark.length]
      const a = random() * Math.PI * 2
      const v = speed * (0.4 + random() * 0.6)
      Object.assign(s, { x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, life: 0.35 + random() * 0.3, color })
    }
  }

  pop(x: number, y: number, label: string) {
    Object.assign(this.pops[this.nextPop++ % this.pops.length], { x, y, life: 1, label })
  }

  update(dt: number) {
    this.spark.forEach((s) => {
      if (s.life <= 0) return
      s.life -= dt
      s.x += s.vx * dt
      s.y += s.vy * dt
      s.vx *= 0.94
      s.vy *= 0.94
    })
    this.pops.forEach((p) => {
      p.life -= dt
      p.y -= 14 * dt
    })
  }

  draw(ctx: CanvasRenderingContext2D) {
    this.spark.forEach((s) => {
      if (s.life <= 0) return
      ctx.globalAlpha = Math.min(1, s.life * 3)
      rect(ctx, s.x - 1, s.y - 1, 2, 2, s.color)
    })
    ctx.globalAlpha = 1
    this.pops.forEach((p) => p.life > 0 && text(ctx, p.label, p.x, p.y, INK.blue, 10))
  }
}

import { INK, clear, disc, rect, text } from './draw'
import { FIELD, TICK, type Button, type Game, type GameDef, type GameEnv, type Input } from './game'

const SIZE = 4
const TILE = 46
const GAP = 4
const BOARD = SIZE * TILE + (SIZE + 1) * GAP
const X0 = (FIELD.w - BOARD) / 2
const Y0 = 30
/** Slide time; short enough that quick play never waits on it */
const SLIDE = 0.09
const POP = 0.16
const GOAL = 11
/** How long the end plays out before the console takes over */
const DEATH = 0.9
const WIN = 1

type Dir = { dr: number; dc: number }
const DIRS: Partial<Record<Button, Dir>> = { up: { dr: -1, dc: 0 }, down: { dr: 1, dc: 0 }, left: { dr: 0, dc: -1 }, right: { dr: 0, dc: 1 } }

/** Tile colours by exponent (1 = 2, 11 = 2048) */
const SKIN = ['', '#2d5363', '#3b7488', '#ff9d3c', '#ff7a2e', '#ff5a52', '#ff77c0', '#ffe14d', '#4dff8e', '#4aa8ff', '#b47cff', '#e6f7fb']

/** Slides one line toward index 0. `dest[i]` is where the tile that stood at i ends up, -1 if it was empty. */
export function slideLine(line: readonly number[]) {
  const out = line.map(() => 0)
  const dest = line.map(() => -1)
  const fresh = line.map(() => false)
  let w = 0
  let gain = 0
  line.forEach((v, i) => {
    if (!v) return
    // A tile made this move cannot merge again, or [2,2,4] would become 8
    if (w > 0 && out[w - 1] === v && !fresh[w - 1]) {
      out[w - 1] += 1
      fresh[w - 1] = true
      dest[i] = w - 1
      gain += 2 ** out[w - 1]
      return
    }
    out[w] = v
    dest[i] = w
    w += 1
  })
  return { out, dest, gain }
}

export function hasMoves(cells: readonly number[]) {
  return cells.some((v, i) => {
    const [r, c] = [Math.floor(i / SIZE), i % SIZE]
    return !v || (c < SIZE - 1 && cells[i + 1] === v) || (r < SIZE - 1 && cells[i + SIZE] === v)
  })
}

type Tile = { v: number; r: number; c: number; fr: number; fc: number; t: number; pop: number; born: number }
type Ghost = { v: number; r: number; c: number; fr: number; fc: number; t: number }
type Spark = { x: number; y: number; vx: number; vy: number; life: number; color: string }
type Popup = { label: string; x: number; y: number; t: number }

const ease = (k: number) => 1 - (1 - Math.min(1, k)) ** 3
const cellX = (c: number) => X0 + GAP + c * (TILE + GAP)
const cellY = (r: number) => Y0 + GAP + r * (TILE + GAP)

export class Twenty48 implements Game {
  score = 0
  over: Game['over'] = null
  private tiles: (Tile | null)[] = Array.from({ length: SIZE * SIZE }, () => null)
  private ghosts: Ghost[] = []
  private sparks: Spark[] = []
  private popups: Popup[] = []
  private moves = 0
  private clock = 0
  private shake = 0
  private flash = 0
  private queued: Dir | null = null
  private ending: 'won' | 'lost' | null = null
  private endTimer = 0
  private lastDrag: { x: number; y: number } | null = null
  private dragSpent = false

  /** `start` is exponents row by row; only tests pass it */
  constructor(private env: GameEnv, start?: readonly number[]) {
    if (start) start.forEach((v, i) => (this.tiles[i] = v ? this.tile(v, i, 0) : null))
    else [0, 1].forEach(() => this.spawn(-POP))
    if (!hasMoves(this.cells)) this.finish('lost')
  }

  get cells() {
    return this.tiles.map((t) => t?.v ?? 0)
  }

  step(input: Input) {
    this.clock += TICK
    this.age()
    if (this.ending) return this.tickEnd()
    input.pressed.forEach((b) => this.ask(DIRS[b]))
    this.swipe(input.pointer)
    // One move waits in line, taken as soon as the slide has landed
    if (this.queued && this.settled()) {
      const dir = this.queued
      this.queued = null
      this.slide(dir)
    }
  }

  private ask(dir: Dir | undefined) {
    if (!dir) return
    if (this.settled()) this.slide(dir)
    else this.queued = dir
  }

  private settled() {
    return this.tiles.every((t) => !t || t.t >= SLIDE)
  }

  private swipe(p: Input['pointer']) {
    if (!p?.down) {
      this.lastDrag = null
      this.dragSpent = false
      return
    }
    if (!this.lastDrag) this.lastDrag = { x: p.x, y: p.y }
    const [dx, dy] = [p.x - this.lastDrag.x, p.y - this.lastDrag.y]
    if (this.dragSpent || Math.max(Math.abs(dx), Math.abs(dy)) < 18) return
    this.dragSpent = true
    const horizontal = Math.abs(dx) > Math.abs(dy)
    this.ask(horizontal ? (dx > 0 ? DIRS.right : DIRS.left) : dy > 0 ? DIRS.down : DIRS.up)
  }

  private tile(v: number, i: number, born: number): Tile {
    const [r, c] = [Math.floor(i / SIZE), i % SIZE]
    return { v, r, c, fr: r, fc: c, t: SLIDE, pop: POP, born }
  }

  private slide(dir: Dir) {
    const next: (Tile | null)[] = this.tiles.map(() => null)
    let moved = false
    let gained = 0
    let best = 0
    for (let k = 0; k < SIZE; k++) {
      const at = (i: number) => (dir.dr ? (dir.dr > 0 ? SIZE - 1 - i : i) * SIZE + k : k * SIZE + (dir.dc > 0 ? SIZE - 1 - i : i))
      const line = Array.from({ length: SIZE }, (_, i) => this.tiles[at(i)]?.v ?? 0)
      const { dest, gain } = slideLine(line)
      gained += gain
      dest.forEach((d, i) => {
        const old = this.tiles[at(i)]
        if (!old) return
        const to = at(d)
        if (to !== at(i)) moved = true
        const merged = next[to]
        if (merged) {
          merged.v += 1
          merged.pop = -SLIDE
          best = Math.max(best, merged.v)
          this.ghosts.push({ v: old.v, r: merged.r, c: merged.c, fr: old.r, fc: old.c, t: 0 })
          return
        }
        next[to] = { v: old.v, r: Math.floor(to / SIZE), c: to % SIZE, fr: old.r, fc: old.c, t: 0, pop: POP, born: POP }
      })
    }
    if (!moved) return
    this.tiles = next
    this.moves += 1
    this.score += gained
    this.after(gained, best)
  }

  private after(gained: number, best: number) {
    if (gained > 0) {
      this.celebrate(best)
    } else {
      this.env.sfx('click')
    }
    this.spawn(SLIDE)
    if (best >= GOAL) this.finish('won')
    else if (!hasMoves(this.cells)) this.finish('lost')
  }

  private celebrate(best: number) {
    this.env.sfx(best >= 7 ? 'chime' : 'beep')
    this.tiles.forEach((t) => {
      if (!t || t.pop >= 0) return
      const [x, y] = [cellX(t.c) + TILE / 2, cellY(t.r) + TILE / 2]
      for (let i = 0; i < 6 + t.v; i++) this.spark(x, y, SKIN[t.v])
      this.popups.push({ label: `+${2 ** t.v}`, x, y, t: 0 })
      if (this.popups.length > 4) this.popups.shift()
    })
    // Small merges barely nudge the screen; big ones thump
    this.shake = Math.max(this.shake, best >= 5 ? 0.12 + best * 0.015 : 0.05)
  }

  private spark(x: number, y: number, color: string) {
    if (this.sparks.length >= 90) this.sparks.shift()
    const a = this.env.random() * Math.PI * 2
    const s = 40 + this.env.random() * 90
    this.sparks.push({ x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s, life: 0.35 + this.env.random() * 0.25, color })
  }

  private spawn(delay: number) {
    const free = this.tiles.flatMap((t, i) => (t ? [] : [i]))
    if (free.length === 0) return
    const i = free[Math.floor(this.env.random() * free.length)]
    // One in ten is a 4, so no two games open alike
    this.tiles[i] = this.tile(this.env.random() < 0.1 ? 2 : 1, i, -delay)
  }

  private finish(kind: 'won' | 'lost') {
    this.ending = kind
    this.endTimer = kind === 'won' ? WIN : DEATH
    this.flash = kind === 'won' ? 0.5 : 0
    if (kind === 'won') this.env.sfx('chime')
    else this.env.sfx('buzz')
    this.shake = Math.max(this.shake, kind === 'lost' ? 0.3 : 0.2)
  }

  private tickEnd() {
    this.endTimer -= TICK
    if (this.endTimer <= 0) this.over = this.ending
  }

  private age() {
    this.tiles.forEach((t) => {
      if (!t) return
      t.t += TICK
      t.pop += TICK
      t.born += TICK
    })
    this.ghosts.forEach((g) => (g.t += TICK))
    this.ghosts = this.ghosts.filter((g) => g.t < SLIDE)
    this.sparks.forEach((s) => {
      s.x += s.vx * TICK
      s.y += s.vy * TICK
      s.vy += 200 * TICK
      s.life -= TICK
    })
    this.sparks = this.sparks.filter((s) => s.life > 0)
    this.popups.forEach((p) => (p.t += TICK))
    this.popups = this.popups.filter((p) => p.t < 0.6)
    this.shake = Math.max(0, this.shake - TICK)
    this.flash = Math.max(0, this.flash - TICK)
  }

  draw(ctx: CanvasRenderingContext2D) {
    clear(ctx, INK.black)
    this.drawStrip(ctx)
    ctx.save()
    if (this.shake > 0) ctx.translate(Math.sin(this.clock * 90) * this.shake * 14, Math.cos(this.clock * 70) * this.shake * 10)
    this.drawBoard(ctx)
    this.ghosts.forEach((g) => this.drawTile(ctx, g.v, g.fr, g.fc, g.r, g.c, g.t / SLIDE, 1))
    this.tiles.forEach((t) => t && this.drawLive(ctx, t))
    this.drawEffects(ctx)
    ctx.restore()
    if (this.flash > 0) {
      ctx.globalAlpha = Math.min(1, this.flash * 1.6)
      rect(ctx, 0, 0, FIELD.w, FIELD.h, INK.white)
      ctx.globalAlpha = 1
    }
    if (this.ending === 'lost') {
      ctx.globalAlpha = 0.5 * (1 - this.endTimer / DEATH)
      rect(ctx, 0, 0, FIELD.w, FIELD.h, INK.red)
      ctx.globalAlpha = 1
    }
  }

  private drawStrip(ctx: CanvasRenderingContext2D) {
    text(ctx, `SCORE ${this.score}`, X0, 14, INK.white, 11, 'left')
    const top = Math.max(0, ...this.cells)
    const right = this.moves === 0 ? 'ARROWS SLIDE' : `BEST ${top ? 2 ** top : 0}`
    const blink = this.moves === 0 && Math.floor(this.clock * 2.5) % 2 === 0
    text(ctx, right, X0 + BOARD, 14, blink ? INK.yellow : INK.grey, 11, 'right')
  }

  private drawBoard(ctx: CanvasRenderingContext2D) {
    rect(ctx, X0, Y0, BOARD, BOARD, INK.slate)
    for (let i = 0; i < SIZE * SIZE; i++) rect(ctx, cellX(i % SIZE), cellY(Math.floor(i / SIZE)), TILE, TILE, INK.night)
  }

  private drawLive(ctx: CanvasRenderingContext2D, t: Tile) {
    if (t.born < 0) return
    const grow = t.born < POP ? ease(t.born / POP) : 1
    const bump = t.pop > 0 && t.pop < POP ? 1 + 0.2 * Math.sin((t.pop / POP) * Math.PI) : 1
    this.drawTile(ctx, t.v, t.fr, t.fc, t.r, t.c, t.t / SLIDE, grow * bump)
  }

  private drawTile(ctx: CanvasRenderingContext2D, v: number, fr: number, fc: number, r: number, c: number, k: number, scale: number) {
    const e = ease(k)
    const [cx, cy] = [cellX(fc + (c - fc) * e) + TILE / 2, cellY(fr + (r - fr) * e) + TILE / 2]
    const size = TILE * scale
    if (v >= GOAL) rect(ctx, cx - size / 2 - 3, cy - size / 2 - 3, size + 6, size + 6, INK.yellow)
    rect(ctx, cx - size / 2, cy - size / 2, size, size, SKIN[v] ?? INK.white)
    // Light top edge gives every tile a little height
    rect(ctx, cx - size / 2, cy - size / 2, size, 3 * scale, 'rgba(255,255,255,0.25)')
    const label = String(2 ** v)
    const dark = v >= 7 && v !== 9 && v !== 10
    text(ctx, label, cx, cy + 1, dark || v === 3 ? INK.black : INK.white, (label.length > 3 ? 15 : label.length > 2 ? 19 : 24) * scale)
  }

  private drawEffects(ctx: CanvasRenderingContext2D) {
    this.sparks.forEach((s) => disc(ctx, s.x, s.y, 1 + s.life * 5, s.color))
    this.popups.forEach((p) => {
      // Dark plate so the number reads over any tile colour
      const [x, y] = [p.x, p.y - 22 - p.t * 30]
      rect(ctx, x - 17, y - 7, 34, 14, INK.black)
      text(ctx, p.label, x, y, INK.yellow, 11)
    })
  }
}

export const twenty48: GameDef = {
  id: 'twenty48',
  title: '2048',
  hint: 'arrows · slide, merge equal tiles, reach 2048',
  icon: (ctx) => {
    rect(ctx, 0, 0, 48, 36, INK.slate)
    ;[[2, 2, 1], [25, 2, 3], [2, 19, 5], [25, 19, 7]].forEach(([x, y, v]) => rect(ctx, x, y, 21, 15, SKIN[v]))
    ;[['2', 12, 10, INK.white], ['0', 35, 10, INK.black], ['4', 12, 27, INK.white], ['8', 35, 27, INK.black]].forEach(([d, x, y, c]) => text(ctx, String(d), Number(x), Number(y), String(c), 15))
  },
  create: (env) => new Twenty48(env),
}

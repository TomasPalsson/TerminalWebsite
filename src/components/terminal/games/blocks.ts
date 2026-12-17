import { INK, clear, rect, text } from './draw'
import { TICK, type Game, type GameDef, type GameEnv, type Input } from './game'
import {
  BX, BY, CELL, COLORS, H, W, Sparks, block, collapse, fallEvery, fits, fullRows, landingY, levelOf, newPiece, shuffledBag, turned,
  type Cell, type Piece,
} from './blocksParts'

const LOCK = 0.45
const DAS = 0.17
const REPEAT = 0.05
const CLEAR_TIME = 0.35
const DYING_TIME = 1
/** Turns and slides that may keep a resting piece from locking, so nobody can stall forever */
const MAX_RESETS = 12
/** A click that started the game must not also drop the first piece */
const ARM = 0.25
const SOFT_EVERY = 0.035

type Phase = 'play' | 'clear' | 'dying'

export class Blocks implements Game {
  score = 0
  over: Game['over'] = null
  lines = 0
  grid = new Uint8Array(W * H)
  piece: Piece
  phase: Phase = 'play'
  private queue: number[] = []
  private clock = 0
  private phaseTime = 0
  private fall = 0
  private grounded = 0
  private resets = 0
  /** Direction of the held side button, and how long it has been held */
  private dir = 0
  private charge = 0
  /** Down only speeds the piece you started pushing it on, not the next one */
  private softReady = false
  private rows: number[] = []
  private sparks = new Sparks()
  private shake = 0
  private pulse = 0
  private levelFlash = 0
  private lastLock: Cell[] = []
  private trail = { x: 0, w: 0, top: 0, bottom: 0, t: 0 }

  constructor(private env: GameEnv) {
    this.piece = newPiece(this.take())
  }

  get level() {
    return levelOf(this.lines)
  }

  private take(): number {
    if (this.queue.length < 8) this.queue.push(...shuffledBag(this.env.random))
    return this.queue.shift() as number
  }

  step(input: Input) {
    this.clock += TICK
    this.sparks.update()
    this.shake = Math.max(0, this.shake - TICK)
    this.pulse = Math.max(0, this.pulse - TICK)
    this.levelFlash = Math.max(0, this.levelFlash - TICK)
    this.trail.t = Math.max(0, this.trail.t - TICK)
    this.phaseTime += TICK
    if (this.phase === 'dying') {
      if (this.phaseTime >= DYING_TIME) this.over = 'lost'
      return
    }
    const dx = this.sideSteps(input)
    if (this.phase === 'clear') {
      if (this.phaseTime >= CLEAR_TIME) this.finishClear()
      return
    }
    if (this.control(input, dx)) return
    this.gravity(input)
  }

  /** -1, 0 or 1 cells to slide this step: once on the press, then repeating after a short delay */
  private sideSteps({ held, pressed }: Input): number {
    if (pressed.has('left') || pressed.has('right')) {
      this.dir = pressed.has('left') ? -1 : 1
      this.charge = 0
      return this.dir
    }
    if (this.dir && !held.has(this.dir < 0 ? 'left' : 'right')) {
      this.dir = held.has('left') ? -1 : held.has('right') ? 1 : 0
      this.charge = 0
    }
    if (!this.dir) return 0
    this.charge += TICK
    if (this.charge < DAS) return 0
    this.charge = DAS - REPEAT
    return this.dir
  }

  /** True when the piece locked and the rest of the step is moot */
  private control({ pressed }: Input, dx: number): boolean {
    const p = this.piece
    if (dx && fits(this.grid, p.cells, p.x + dx, p.y)) {
      p.x += dx
      this.touched()
    }
    if (pressed.has('up')) {
      const next = turned(this.grid, p)
      if (next) {
        this.piece = next
        this.env.sfx('click')
        this.touched()
      }
    }
    if (pressed.has('a') && this.clock > ARM) {
      this.hardDrop()
      return true
    }
    return false
  }

  private touched() {
    if (this.grounded > 0 && this.resets < MAX_RESETS) {
      this.grounded = 0
      this.resets += 1
    }
  }

  private gravity({ held }: Input) {
    if (!held.has('down')) this.softReady = true
    const soft = held.has('down') && this.softReady
    const p = this.piece
    if (!fits(this.grid, p.cells, p.x, p.y + 1)) {
      this.fall = 0
      this.grounded += soft ? TICK * 3 : TICK
      if (this.grounded >= LOCK) this.lock(false)
      return
    }
    this.grounded = 0
    this.fall += TICK
    const every = soft ? Math.min(fallEvery(this.level), SOFT_EVERY) : fallEvery(this.level)
    if (this.fall >= every) {
      this.fall -= every
      p.y += 1
    }
  }

  private hardDrop() {
    const p = this.piece
    const y = landingY(this.grid, p)
    const xs = p.cells.map(([cx]) => cx + p.x)
    const left = Math.min(...xs)
    this.trail = { x: left, w: Math.max(...xs) - left + 1, top: p.y, bottom: y, t: 0.15 }
    p.y = y
    this.shake = 0.12
    this.env.sfx('thud')
    this.lock(true)
  }

  private lock(hard: boolean) {
    const p = this.piece
    this.lastLock = p.cells.map(([cx, cy]): Cell => [cx + p.x, cy + p.y])
    this.pulse = 0.18
    this.softReady = false
    if (this.lastLock.some(([, y]) => y < 0)) return this.die()
    this.lastLock.forEach(([x, y]) => {
      this.grid[y * W + x] = p.kind + 1
      if (hard) this.sparks.burst(BX + x * CELL + CELL / 2, BY + (y + 1) * CELL, COLORS[p.kind], 2, 70, this.env.random)
    })
    if (!hard) this.env.sfx('thud')
    this.rows = fullRows(this.grid)
    if (this.rows.length) this.startClear()
    else this.spawn()
  }

  private startClear() {
    const n = this.rows.length
    this.phase = 'clear'
    this.phaseTime = 0
    this.shake = 0.1 + 0.05 * n
    this.score += n * this.level
    const before = this.level
    this.lines += n
    this.env.sfx(n === 4 ? 'chime' : 'beep')
    if (this.level > before) {
      this.levelFlash = 1.5
      this.env.sfx('chime')
    }
    this.rows.forEach((r) => {
      for (let x = 0; x < W; x++) this.sparks.burst(BX + x * CELL + CELL / 2, BY + r * CELL + CELL / 2, COLORS[this.grid[r * W + x] - 1], n, 90, this.env.random)
    })
  }

  private finishClear() {
    collapse(this.grid, this.rows)
    this.rows = []
    this.phase = 'play'
    this.spawn()
  }

  private spawn() {
    this.piece = newPiece(this.take())
    this.fall = 0
    this.grounded = 0
    this.resets = 0
    const p = this.piece
    if (!fits(this.grid, p.cells, p.x, p.y)) this.die()
  }

  private die() {
    this.phase = 'dying'
    this.phaseTime = 0
    this.shake = 0.3
    this.env.sfx('buzz')
  }

  draw(ctx: CanvasRenderingContext2D) {
    clear(ctx, INK.black)
    const amp = Math.min(3, this.shake * 20)
    ctx.save()
    ctx.translate(Math.sin(this.clock * 131) * amp, Math.cos(this.clock * 97) * amp)
    this.drawWell(ctx)
    this.sparks.draw(ctx)
    ctx.restore()
    this.drawStats(ctx)
    this.drawNext(ctx)
  }

  private drawWell(ctx: CanvasRenderingContext2D) {
    rect(ctx, BX - 3, BY - 3, W * CELL + 6, H * CELL + 6, INK.slate)
    rect(ctx, BX, BY, W * CELL, H * CELL, INK.night)
    for (let x = 1; x < W; x++) rect(ctx, BX + x * CELL, BY, 1, H * CELL, '#102530')
    for (let y = 1; y < H; y++) rect(ctx, BX, BY + y * CELL, W * CELL, 1, '#102530')
    for (let i = 0; i < W * H; i++) {
      if (this.grid[i]) block(ctx, BX + (i % W) * CELL, BY + Math.floor(i / W) * CELL, COLORS[this.grid[i] - 1])
    }
    if (this.phase === 'play') this.drawActive(ctx)
    this.drawEffects(ctx)
  }

  private drawActive(ctx: CanvasRenderingContext2D) {
    const p = this.piece
    const ghost = landingY(this.grid, p)
    ctx.globalAlpha = 0.4
    if (ghost > p.y) p.cells.forEach(([cx, cy]) => cy + ghost >= 0 && block(ctx, BX + (cx + p.x) * CELL, BY + (cy + ghost) * CELL, COLORS[p.kind]))
    ctx.globalAlpha = 1
    p.cells.forEach(([cx, cy]) => cy + p.y >= 0 && block(ctx, BX + (cx + p.x) * CELL, BY + (cy + p.y) * CELL, COLORS[p.kind]))
  }

  private drawEffects(ctx: CanvasRenderingContext2D) {
    if (this.trail.t > 0) {
      ctx.globalAlpha = (this.trail.t / 0.15) * 0.35
      const top = Math.max(0, this.trail.top)
      rect(ctx, BX + this.trail.x * CELL, BY + top * CELL, this.trail.w * CELL, (this.trail.bottom - top) * CELL, INK.white)
      ctx.globalAlpha = 1
    }
    if (this.pulse > 0 && this.phase !== 'dying') {
      ctx.globalAlpha = (this.pulse / 0.18) * 0.7
      this.lastLock.forEach(([x, y]) => rect(ctx, BX + x * CELL, BY + y * CELL, CELL, CELL, INK.white))
      ctx.globalAlpha = 1
    }
    if (this.phase === 'clear' && Math.floor(this.phaseTime / 0.06) % 2 === 0) {
      this.rows.forEach((r) => rect(ctx, BX, BY + r * CELL, W * CELL, CELL, INK.white))
    }
    if (this.phase === 'dying') {
      const filled = Math.min(H, Math.floor(this.phaseTime / 0.03))
      rect(ctx, BX, BY + (H - filled) * CELL, W * CELL, filled * CELL, INK.grey)
    }
  }

  private drawStats(ctx: CanvasRenderingContext2D) {
    const flash = this.levelFlash > 0 && Math.floor(this.levelFlash / 0.12) % 2 === 0
    text(ctx, 'SCORE', 10, 30, INK.grey, 10, 'left')
    text(ctx, String(this.score), 10, 45, INK.white, 16, 'left')
    text(ctx, 'LEVEL', 10, 76, INK.grey, 10, 'left')
    text(ctx, String(this.level), 10, 91, flash ? INK.yellow : INK.green, 16, 'left')
    rect(ctx, 10, 104, 80, 4, INK.slate)
    rect(ctx, 10, 104, (this.lines % 10) * 8, 4, INK.green)
    text(ctx, 'LINES', 10, 128, INK.grey, 10, 'left')
    text(ctx, String(this.lines), 10, 143, INK.white, 16, 'left')
  }

  private drawNext(ctx: CanvasRenderingContext2D) {
    const kind = this.queue[0]
    const shape = newPiece(kind)
    text(ctx, 'NEXT', 226, 30, INK.grey, 10, 'left')
    rect(ctx, 226, 40, 64, 40, INK.night)
    const xs = shape.cells.map(([x]) => x)
    const ys = shape.cells.map(([, y]) => y)
    const [w, h] = [Math.max(...xs) - Math.min(...xs) + 1, Math.max(...ys) - Math.min(...ys) + 1]
    shape.cells.forEach(([x, y]) => block(ctx, 226 + 32 - (w * 9) / 2 + (x - Math.min(...xs)) * 9, 60 - (h * 9) / 2 + (y - Math.min(...ys)) * 9, COLORS[kind], 9))
    ;['←→ move', 'UP   turn', 'DOWN soft', 'A    drop'].forEach((line, i) => text(ctx, line, 226, 150 + i * 14, INK.grey, 10, 'left'))
  }
}

export const blocks: GameDef = {
  id: 'blocks',
  title: 'Blocks',
  hint: 'arrows move, up turns, a drops',
  icon: (ctx) => {
    const put = (x: number, y: number, kind: number) => block(ctx, x * 6, y * 6, COLORS[kind], 6)
    ;[0, 1, 2, 3, 4, 6, 7].forEach((x) => put(x, 5, x % 5 === 0 ? 4 : x % 2 ? 3 : 0))
    ;[0, 1, 3, 4, 7].forEach((x) => put(x, 4, x < 2 ? 6 : 1))
    ;[[3, 0], [2, 1], [3, 1], [4, 1]].forEach(([x, y]) => put(x, y, 2))
  },
  create: (env) => new Blocks(env),
}

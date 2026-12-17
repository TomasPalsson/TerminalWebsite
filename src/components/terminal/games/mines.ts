import { seededRandom } from '../random'
import { INK, clear, disc, line, rect, text } from './draw'
import { TICK, type Button, type Game, type GameDef, type GameEnv, type Input } from './game'
import { Board, CELL, COLS, FLAG, GX, GY, MINES, N, OPEN, ROWS, SAFE_CELLS, Particles, cellAt, timeBonus, type Reveal } from './minesParts'

/** Seconds a button must stay down on a cell to plant or lift a flag */
const HOLD = 0.4
const POP = 0.16
const NUMBER_COLORS = ['', INK.blue, INK.green, INK.red, INK.purple, INK.orange, '#3fe0d0', INK.pink, INK.white]
const DUST = [INK.grey, INK.white, INK.slate]
const BLAST = [INK.orange, INK.yellow, INK.red, INK.white]
const CONFETTI = [INK.green, INK.yellow, INK.pink, INK.blue, INK.orange]
const STEPS: Partial<Record<Button, [number, number]>> = { up: [0, -1], down: [0, 1], left: [-1, 0], right: [1, 0] }

const centre = (i: number) => ({ x: GX + (i % COLS) * CELL + CELL / 2, y: GY + Math.floor(i / COLS) * CELL + CELL / 2 })

class Mines implements Game {
  score = 0
  over: Game['over'] = null
  private board = new Board()
  private fx: () => number
  private sparks = new Particles()
  private cursor = (Math.floor(ROWS / 2) - 1) * COLS + Math.floor(COLS / 2) - 1
  private clock = 0
  private time = 0
  private phase: 'play' | 'dying' | 'winning' = 'play'
  private endT = 0
  private finale: number[] = []
  private next = 0
  private shake = 0
  private flash = 0
  private flashColor: string = INK.white
  private hitCell = -1
  private holding = -1
  private holdT = 0
  private fired = false
  private repeatKey: Button | null = null
  private repeatT = 0
  /** Seconds since each cell opened (negative while the ripple has not reached it) and since each flag moved */
  private pop = new Float32Array(N).fill(1)
  private flagPop = new Float32Array(N).fill(1)
  private shown = new Uint8Array(N)

  constructor(private env: GameEnv) {
    // Own stream for effects, so sparks never change where the mines are
    this.fx = seededRandom(Math.floor(env.random() * 4294967296))
  }

  step(input: Input) {
    this.clock += TICK
    this.tick()
    if (this.phase === 'play') this.play(input)
    else this.finish()
  }

  private tick() {
    this.sparks.step()
    this.shake = Math.max(0, this.shake - TICK * 2.2)
    this.flash = Math.max(0, this.flash - TICK * 3)
    for (let i = 0; i < N; i++) {
      this.flagPop[i] = Math.min(1, this.flagPop[i] + TICK * 5)
      if (this.pop[i] >= 1) continue
      const before = this.pop[i]
      this.pop[i] += TICK
      if (before < 0 && this.pop[i] >= 0) this.burst(i, 3, DUST, 70)
    }
    if (this.board.placed && this.phase === 'play') this.time += TICK
  }

  private burst(cell: number, n: number, colours: readonly string[], speed: number) {
    const { x, y } = centre(cell)
    this.sparks.emit(x, y, n, colours, speed, this.fx)
  }

  private play({ held, pressed, pointer }: Input) {
    if (pointer) this.moveTo(cellAt(pointer.x, pointer.y))
    this.walk(held, pressed)
    // A click beside the board must not dig the cell the cursor was left on
    if (pressed.has('a') && !(pointer && cellAt(pointer.x, pointer.y) < 0)) {
      this.holding = this.cursor
      this.holdT = 0
      this.fired = false
    }
    if (this.holding < 0) return
    if (!held.has('a')) {
      if (!this.fired) this.tap(this.holding)
      this.holding = -1
      return
    }
    this.holdT += TICK
    if (!this.fired && this.holdT >= HOLD && this.board.state[this.holding] !== OPEN) {
      this.fired = true
      this.plant(this.holding)
    }
  }

  /** Arrows step one cell, then repeat while held */
  private walk(held: ReadonlySet<Button>, pressed: ReadonlySet<Button>) {
    const fresh = (Object.keys(STEPS) as Button[]).find((b) => pressed.has(b))
    if (fresh) {
      this.repeatKey = fresh
      this.repeatT = 0
      this.stepCursor(fresh)
    } else if (this.repeatKey && held.has(this.repeatKey)) {
      this.repeatT += TICK
      if (this.repeatT >= 0.3) {
        this.repeatT -= 0.07
        this.stepCursor(this.repeatKey)
      }
    } else this.repeatKey = null
  }

  private stepCursor(button: Button) {
    const [dx, dy] = STEPS[button] ?? [0, 0]
    const [x, y] = [(this.cursor % COLS) + dx, Math.floor(this.cursor / COLS) + dy]
    if (x >= 0 && y >= 0 && x < COLS && y < ROWS) this.moveTo(y * COLS + x)
  }

  /** Moving off the cell cancels a hold, so a flag is never planted by accident */
  private moveTo(cell: number) {
    if (cell < 0 || cell === this.cursor) return
    this.cursor = cell
    this.holding = -1
  }

  private plant(cell: number) {
    this.board.toggleFlag(cell)
    this.flagPop[cell] = 0
    this.env.sfx('click')
    this.burst(cell, 5, [INK.red, INK.white], 60)
  }

  private tap(cell: number) {
    const state = this.board.state[cell]
    if (state === FLAG) {
      this.shake = Math.max(this.shake, 0.15)
      this.env.sfx('blop')
    } else this.reveal(state === OPEN ? this.board.chord(cell) : this.dig(cell))
  }

  private dig(cell: number) {
    if (!this.board.placed) this.board.place(cell, this.env.random)
    return this.board.dig(cell)
  }

  private reveal(found: Reveal) {
    if (found.cells.length === 0 && found.hit < 0) return
    found.cells.forEach((c, k) => (this.pop[c] = -found.depth[k] * 0.035 - TICK))
    this.env.sfx(found.cells.length >= 5 ? 'whoosh' : 'blip')
    if (found.hit >= 0) return this.explode(found.hit)
    this.score = this.board.opened
    if (this.board.won) this.win()
  }

  private explode(hit: number) {
    this.phase = 'dying'
    this.hitCell = hit
    const [hx, hy] = [hit % COLS, Math.floor(hit / COLS)]
    const distance = (i: number) => Math.hypot((i % COLS) - hx, Math.floor(i / COLS) - hy)
    this.finale = Array.from({ length: N }, (_, i) => i).filter((i) => this.board.mine[i]).sort((a, b) => distance(a) - distance(b))
    this.flash = 1
    this.flashColor = INK.orange
    this.shake = 1
    this.env.sfx('buzz')
  }

  private win() {
    this.phase = 'winning'
    this.score = this.board.opened + timeBonus(this.time)
    this.finale = Array.from({ length: N }, (_, i) => i).filter((i) => this.board.mine[i])
    this.finale.forEach((i) => (this.board.state[i] = FLAG))
    this.env.sfx('chime')
  }

  /** Mines go off one after another (or flags burst into confetti), then the game ends */
  private finish() {
    this.endT += TICK
    const gap = this.phase === 'dying' ? 0.08 : 0.1
    while (this.next < this.finale.length && this.endT >= this.next * gap) this.trigger(this.finale[this.next++])
    if (this.endT < this.finale.length * gap + (this.phase === 'dying' ? 0.7 : 0.9)) return
    this.over = this.phase === 'dying' ? 'lost' : 'won'
  }

  private trigger(cell: number) {
    if (this.phase === 'winning') {
      this.flagPop[cell] = 0
      this.burst(cell, 10, CONFETTI, 130)
      return
    }
    this.shown[cell] = 1
    this.pop[cell] = 0
    this.burst(cell, 12, BLAST, 150)
    this.shake = Math.max(this.shake, 0.55)
    if (this.next % 3 === 0) this.env.sfx('thud')
  }

  draw(ctx: CanvasRenderingContext2D) {
    clear(ctx, INK.black)
    const amp = this.shake * this.shake * 6
    ctx.save()
    ctx.translate(Math.sin(this.clock * 83) * amp, Math.cos(this.clock * 71) * amp)
    for (let i = 0; i < N; i++) this.drawCell(ctx, i)
    this.drawCursor(ctx)
    this.sparks.draw(ctx)
    ctx.restore()
    if (this.flash > 0) {
      ctx.globalAlpha = this.flash * 0.35
      rect(ctx, 0, 0, 320, 240, this.flashColor)
      ctx.globalAlpha = 1
    }
    this.drawStrip(ctx)
  }

  private drawCell(ctx: CanvasRenderingContext2D, i: number) {
    const [x, y] = [GX + (i % COLS) * CELL, GY + Math.floor(i / COLS) * CELL]
    const age = this.pop[i]
    const open = this.board.state[i] === OPEN && age >= 0
    const mine = this.shown[i] === 1
    if (!open && !mine) return this.drawClosed(ctx, i, x, y)
    // Squash in: a freshly opened cell lands slightly big and settles
    const settle = Math.max(0, 1 - age / POP)
    ctx.save()
    ctx.translate(x + CELL / 2, y + CELL / 2)
    ctx.scale(1 + settle * 0.3, 1 + settle * 0.3)
    rect(ctx, -CELL / 2 + 1, -CELL / 2 + 1, CELL - 2, CELL - 2, i === this.hitCell ? '#8a2420' : mine ? '#3a1a1f' : '#0a151c')
    if (settle > 0) {
      ctx.globalAlpha = settle * 0.7
      rect(ctx, -CELL / 2 + 1, -CELL / 2 + 1, CELL - 2, CELL - 2, mine ? INK.orange : INK.white)
      ctx.globalAlpha = 1
    }
    ctx.restore()
    if (mine) drawMine(ctx, x + CELL / 2, y + CELL / 2)
    else if (this.board.count[i]) text(ctx, String(this.board.count[i]), x + CELL / 2, y + CELL / 2 + 1, NUMBER_COLORS[this.board.count[i]], 17)
  }

  private drawClosed(ctx: CanvasRenderingContext2D, i: number, x: number, y: number) {
    const lit = this.phase === 'winning'
    rect(ctx, x + 1, y + 1, CELL - 2, CELL - 2, '#1a2e38')
    rect(ctx, x + 1, y + 1, CELL - 3, CELL - 3, lit ? '#2d6a58' : '#3a5a69')
    rect(ctx, x + 3, y + 3, CELL - 6, CELL - 6, lit ? '#1f4f44' : INK.slate)
    if (this.board.state[i] === FLAG) drawFlag(ctx, x + CELL / 2, y + CELL / 2, this.flagPop[i])
  }

  private drawCursor(ctx: CanvasRenderingContext2D) {
    const [x, y] = [GX + (this.cursor % COLS) * CELL, GY + Math.floor(this.cursor / COLS) * CELL]
    const pulse = 0.5 + 0.5 * Math.sin(this.clock * 8)
    const color = this.phase === 'play' ? INK.yellow : INK.grey
    ctx.strokeStyle = color
    ctx.lineWidth = 2 + pulse
    ctx.strokeRect(x + 1, y + 1, CELL - 2, CELL - 2)
    const filled = this.holding === this.cursor && !this.fired && this.board.state[this.cursor] !== OPEN ? Math.min(1, this.holdT / HOLD) : 0
    if (filled <= 0.08) return
    // The hold: a ring that closes, then the flag moves
    const [cx, cy] = [x + CELL / 2, y + CELL / 2]
    ctx.strokeStyle = INK.black
    ctx.lineWidth = 6
    ctx.beginPath()
    ctx.arc(cx, cy, 8, 0, Math.PI * 2)
    ctx.stroke()
    ctx.strokeStyle = filled >= 1 ? INK.green : INK.orange
    ctx.lineWidth = 4
    ctx.beginPath()
    ctx.arc(cx, cy, 8, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * filled)
    ctx.stroke()
  }

  private drawStrip(ctx: CanvasRenderingContext2D) {
    rect(ctx, 0, 0, 320, 20, INK.black)
    rect(ctx, 0, 19, 320, 1, INK.slate)
    const left = this.board.flags
    text(ctx, `${this.board.opened}/${SAFE_CELLS}`, 8, 10, INK.green, 12, 'left')
    text(ctx, `F ${MINES - left}`, 312, 10, left > MINES ? INK.red : INK.orange, 12, 'right')
    if (!this.board.placed) return text(ctx, 'A DIG  HOLD A FLAG', 160, 10, INK.white, 11)
    const t = Math.floor(this.time)
    text(ctx, `${Math.floor(t / 60)}:${String(t % 60).padStart(2, '0')}`, 160, 10, INK.white, 12)
  }
}

function drawFlag(ctx: CanvasRenderingContext2D, cx: number, cy: number, age: number) {
  // Lands with a little overshoot
  const s = age >= 1 ? 1 : 1 + Math.sin(age * Math.PI) * 0.35 - (1 - age) * 0.5
  ctx.save()
  ctx.translate(cx, cy + 8)
  ctx.scale(s, s)
  rect(ctx, -6, -2, 12, 3, INK.black)
  rect(ctx, -1, -15, 2, 14, INK.white)
  ctx.fillStyle = INK.red
  ctx.beginPath()
  ctx.moveTo(1, -15)
  ctx.lineTo(10, -11)
  ctx.lineTo(1, -7)
  ctx.fill()
  ctx.restore()
}

function drawMine(ctx: CanvasRenderingContext2D, cx: number, cy: number) {
  ;[0, 1, 2, 3].forEach((k) => {
    const a = (k * Math.PI) / 4
    line(ctx, cx - Math.cos(a) * 9, cy - Math.sin(a) * 9, cx + Math.cos(a) * 9, cy + Math.sin(a) * 9, INK.grey, 2)
  })
  disc(ctx, cx, cy, 6, INK.black)
  rect(ctx, cx - 3, cy - 3, 2, 2, INK.white)
}

export const mines: GameDef = {
  id: 'mines',
  title: 'Mines',
  hint: 'arrows or mouse · a digs · hold a flags',
  icon: (ctx) => {
    for (let k = 0; k < 12; k++) rect(ctx, 1 + (k % 4) * 12, 1 + Math.floor(k / 4) * 12, 11, 11, [5, 6, 7].includes(k) ? '#0a151c' : INK.grey)
    ctx.save()
    ctx.translate(7, 8)
    ctx.scale(0.5, 0.5)
    drawFlag(ctx, 0, 0, 1)
    ctx.restore()
    rect(ctx, 25, 16, 3, 7, INK.blue)
    rect(ctx, 23, 16, 3, 3, INK.blue)
    ctx.save()
    ctx.translate(36.5, 6.5)
    ctx.scale(0.55, 0.55)
    drawMine(ctx, 0, 0)
    ctx.restore()
    rect(ctx, 37, 30, 3, 3, INK.red)
  },
  create: (env) => new Mines(env),
}

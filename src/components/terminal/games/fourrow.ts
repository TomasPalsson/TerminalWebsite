import { INK, clear, disc, line, rect, text } from './draw'
import { FIELD, TICK, type Game, type GameDef, type GameEnv, type Input } from './game'
import {
  BOARD, CELL, COLS, LEVELS, NONE, ROWS, Sparks, TV, YOU, cellX, cellY, chooseMove, connects, dropRow, isFull, matchVerdict,
  newBoard, other, winLine, winScore, type Side,
} from './fourrowParts'

type Phase = 'aim' | 'think' | 'drop' | 'flash'
type Falling = { col: number; row: number; who: Side; x: number; y: number; vy: number; hits: number }

const GRAVITY = 1500
const SETTLE = 90
const HOVER_Y = BOARD.y - 13
const THINK = 0.75
const FLASH = 1.4
const REPEAT = { after: 0.28, every: 0.09 }
const COLOR = { [YOU]: INK.yellow, [TV]: INK.red } as const

class FourRow implements Game {
  score = 0
  over: Game['over'] = null
  private board = newBoard()
  private wins = { you: 0, tv: 0 }
  private played = 0
  private phase: Phase = 'aim'
  private turn: Side = YOU
  private col = 3
  private hoverX = cellX(3)
  private pick = 3
  private clock = 0
  private phaseTime = 0
  private holdTime = 0
  private discs = 0
  private falling: Falling | null = null
  private squash = 0
  private shake = 0
  private line: number[] | null = null
  private message = ''
  private messageTime = 0
  private sparks = new Sparks()

  constructor(private env: GameEnv) {
    this.say('YOUR MOVE', 2)
  }

  step(input: Input) {
    this.clock += TICK
    this.phaseTime += TICK
    this.shake = Math.max(0, this.shake - 14 * TICK)
    this.squash = Math.max(0, this.squash - 5 * TICK)
    this.messageTime = Math.max(0, this.messageTime - TICK)
    this.sparks.update(TICK)
    this.hoverX += (cellX(this.col) - this.hoverX) * Math.min(1, TICK * 22)
    if (this.phase === 'aim') this.aim(input)
    else if (this.phase === 'think') this.think()
    else if (this.phase === 'drop') this.fall()
    else this.celebrate()
  }

  private say(message: string, seconds: number) {
    this.message = message
    this.messageTime = seconds
  }

  private aim({ pressed, held, pointer }: Input) {
    if (pointer) this.col = Math.min(COLS - 1, Math.max(0, Math.floor((pointer.x - BOARD.x) / CELL)))
    const dir = (pressed.has('right') ? 1 : 0) - (pressed.has('left') ? 1 : 0)
    if (dir) this.holdTime = 0
    else this.holdTime = held.has('left') !== held.has('right') ? this.holdTime + TICK : 0
    // Holding an arrow keeps sliding, after a short wait so a tap moves exactly one column
    const slide = this.holdTime > REPEAT.after && (this.holdTime - REPEAT.after) % REPEAT.every < TICK ? (held.has('right') ? 1 : -1) : 0
    this.moveCursor(dir || slide)
    if (pressed.has('a') || pressed.has('down')) this.drop()
  }

  private moveCursor(by: number) {
    if (!by) return
    const next = Math.min(COLS - 1, Math.max(0, this.col + by))
    if (next !== this.col) this.env.sfx('blip')
    this.col = next
  }

  private drop() {
    if (dropRow(this.board, this.col) < 0) {
      this.env.sfx('buzz')
      this.shake = 3
      this.say('COLUMN FULL', 1)
      return
    }
    this.discs += 1
    this.env.sfx('click')
    this.release(this.col, YOU)
  }

  private release(col: number, who: Side) {
    this.falling = { col, row: dropRow(this.board, col), who, x: cellX(col), y: HOVER_Y, vy: 0, hits: 0 }
    this.phase = 'drop'
  }

  private startThink() {
    const level = LEVELS[Math.min(this.played, LEVELS.length - 1)]
    this.pick = chooseMove(this.board, TV, level, this.env.random).col
    this.phase = 'think'
    this.phaseTime = 0
  }

  private think() {
    // The television slides over its column first, so the player can see it coming
    if (this.phaseTime < THINK) {
      if (this.phaseTime > 0.25) this.col = this.pick
      return
    }
    this.release(this.pick, TV)
  }

  private fall() {
    const d = this.falling
    if (!d) return
    d.vy += GRAVITY * TICK
    d.y += d.vy * TICK
    const floor = cellY(d.row)
    if (d.y < floor) return
    d.y = floor
    d.hits += 1
    this.squash = Math.min(1, d.vy / 600)
    this.sparks.burst(d.x, floor + 10, COLOR[d.who], d.hits === 1 ? 6 : 2, 70, this.env.random)
    if (d.hits === 1) {
      this.env.sfx('thud')
      this.shake = Math.max(this.shake, 1.6)
    }
    if (d.vy > SETTLE) d.vy = -d.vy * 0.32
    else this.land(d)
  }

  private land(d: Falling) {
    this.board[d.row * COLS + d.col] = d.who
    this.falling = null
    if (connects(this.board, d.row, d.col)) {
      this.finish(d.who, winLine(this.board, d.row, d.col))
    } else if (isFull(this.board)) {
      this.finish(NONE, null)
    } else {
      this.turn = other(d.who)
      if (this.turn === TV) this.startThink()
      else this.phase = 'aim'
    }
  }

  private finish(winner: Side | typeof NONE, cells: number[] | null) {
    this.played += 1
    this.phase = 'flash'
    this.phaseTime = 0
    this.line = cells
    if (winner === YOU) {
      this.wins.you += 1
      this.score += winScore(this.discs)
      this.env.sfx('chime')
      this.say('YOU TAKE IT', FLASH)
    } else if (winner === TV) {
      this.wins.tv += 1
      this.env.sfx('buzz')
      this.say('TV TAKES IT', FLASH)
    } else {
      this.env.sfx('blop')
      this.say('A DRAW', FLASH)
    }
    cells?.forEach((i) => this.sparks.burst(cellX(i % COLS), cellY(Math.floor(i / COLS)), COLOR[winner as Side], 8, 120, this.env.random))
    this.shake = winner === NONE ? 0 : 4
  }

  private celebrate() {
    if (this.line && this.phaseTime < FLASH - 0.3 && Math.round(this.phaseTime / TICK) % 9 === 0) {
      const i = this.line[Math.floor(this.env.random() * this.line.length)]
      this.sparks.burst(cellX(i % COLS), cellY(Math.floor(i / COLS)), INK.white, 3, 90, this.env.random)
    }
    if (this.phaseTime < FLASH) return
    const verdict = matchVerdict(this.wins.you, this.wins.tv, this.played)
    if (verdict) {
      if (verdict === 'won') this.score += 250
      this.over = verdict
      return
    }
    this.nextGame()
  }

  private nextGame() {
    this.board.fill(NONE)
    this.line = null
    this.discs = 0
    this.turn = this.played % 2 === 0 ? YOU : TV
    this.say(`GAME ${this.played + 1} ${this.turn === YOU ? 'YOU START' : 'TV STARTS'}`, 2)
    if (this.turn === TV) this.startThink()
    else this.phase = 'aim'
    this.phaseTime = 0
  }

  draw(ctx: CanvasRenderingContext2D) {
    clear(ctx)
    ctx.save()
    ctx.translate(Math.sin(this.clock * 90) * this.shake, Math.cos(this.clock * 77) * this.shake)
    this.drawDiscs(ctx)
    drawFrame(ctx)
    this.drawGuides(ctx)
    this.drawWin(ctx)
    this.sparks.draw(ctx)
    ctx.restore()
    this.drawStrip(ctx)
    this.drawMessage(ctx)
  }

  private drawDiscs(ctx: CanvasRenderingContext2D) {
    this.board.forEach((who, i) => who && disc(ctx, cellX(i % COLS), cellY(Math.floor(i / COLS)), 11, COLOR[who as Side]))
    const d = this.falling
    if (d) drawDisc(ctx, d.x, d.y, COLOR[d.who], this.squash)
  }

  private drawGuides(ctx: CanvasRenderingContext2D) {
    if (this.phase !== 'aim' && this.phase !== 'think') return
    const who = this.phase === 'aim' ? YOU : TV
    const bob = Math.sin(this.clock * 6) * 1.5
    drawDisc(ctx, this.hoverX, HOVER_Y + bob, COLOR[who], 0)
    if (this.phase !== 'aim') return
    const row = dropRow(this.board, this.col)
    if (row >= 0) ring(ctx, cellX(this.col), cellY(row), 11, 'rgba(230, 247, 251, 0.45)', 2)
  }

  private drawWin(ctx: CanvasRenderingContext2D) {
    if (this.phase !== 'flash' || !this.line) return
    const on = Math.floor(this.phaseTime * 7) % 2 === 0
    const cells = this.line.map((i) => [cellX(i % COLS), cellY(Math.floor(i / COLS))])
    cells.forEach(([x, y]) => ring(ctx, x, y, 12, on ? INK.white : INK.green, 3))
    if (on) line(ctx, cells[0][0], cells[0][1], cells[cells.length - 1][0], cells[cells.length - 1][1], INK.white, 2)
  }

  private drawStrip(ctx: CanvasRenderingContext2D) {
    rect(ctx, 0, 0, FIELD.w, 17, INK.black)
    rect(ctx, 0, 17, FIELD.w, 1, INK.slate)
    text(ctx, `YOU ${this.wins.you}`, 8, 9, INK.yellow, 11, 'left')
    text(ctx, `G${Math.min(3, this.played + 1)}/3  ${this.score}`, FIELD.w / 2, 9, INK.grey, 10)
    text(ctx, `${this.wins.tv} TV`, FIELD.w - 8, 9, INK.red, 11, 'right')
    if (this.phase === 'flash') return
    const mine = this.turn === YOU
    rect(ctx, mine ? 8 : FIELD.w - 36, 15, 28, 2, mine ? INK.yellow : INK.red)
  }

  private drawMessage(ctx: CanvasRenderingContext2D) {
    const teach = this.played === 0 && this.discs === 0 && this.phase === 'aim'
    if (teach) text(ctx, '< > MOVE    A OR CLICK DROPS', FIELD.w / 2, 228, INK.white, 10)
    else if (this.messageTime > 0) text(ctx, this.message, FIELD.w / 2, 228, INK.white, 10)
  }
}

function drawDisc(ctx: CanvasRenderingContext2D, x: number, y: number, color: string, squash: number) {
  ctx.fillStyle = color
  ctx.beginPath()
  ctx.ellipse(x, y + squash * 2, 11 * (1 + squash * 0.18), 11 * (1 - squash * 0.18), 0, 0, Math.PI * 2)
  ctx.fill()
}

function ring(ctx: CanvasRenderingContext2D, x: number, y: number, r: number, color: string, width: number) {
  ctx.strokeStyle = color
  ctx.lineWidth = width
  ctx.beginPath()
  ctx.arc(x, y, r, 0, Math.PI * 2)
  ctx.stroke()
}

/** The blue board: one outline with a hole per cell, so discs show through and fall behind it */
function drawFrame(ctx: CanvasRenderingContext2D) {
  ctx.fillStyle = INK.blue
  ctx.beginPath()
  ctx.rect(BOARD.x - 4, BOARD.y - 2, COLS * CELL + 8, ROWS * CELL + 6)
  for (let r = 0; r < ROWS; r++) {
    for (let c = 0; c < COLS; c++) {
      ctx.moveTo(cellX(c) + 12, cellY(r))
      ctx.arc(cellX(c), cellY(r), 12, 0, Math.PI * 2)
    }
  }
  ctx.fill('evenodd')
  rect(ctx, BOARD.x - 4, BOARD.y + ROWS * CELL + 4, COLS * CELL + 8, 3, INK.slate)
}

export const fourrow: GameDef = {
  id: 'fourrow',
  title: 'Four in Row',
  hint: '< > aim · A drops · beat the TV, best of three',
  icon: (ctx) => {
    rect(ctx, 2, 1, 44, 34, INK.blue)
    const pattern = ['....y', 'r..yr', 'ry.yy', 'yyryr']
    pattern.forEach((row, j) => {
      for (let i = 0; i < 5; i++) {
        const mark = row[i]
        disc(ctx, 9 + i * 7.6, 7 + j * 7.6, 3.1, mark === 'y' ? INK.yellow : mark === 'r' ? INK.red : INK.night)
      }
    })
  },
  create: (env: GameEnv) => new FourRow(env),
}

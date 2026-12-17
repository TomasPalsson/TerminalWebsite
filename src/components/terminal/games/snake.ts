import { INK, clear, rect } from './draw'
import { FIELD, TICK, type Button, type Game, type GameDef, type GameEnv, type Input } from './game'

const CELL = 16
const COLS = FIELD.w / CELL
const ROWS = FIELD.h / CELL

type Cell = { x: number; y: number }

const TURNS: Partial<Record<Button, Cell>> = { up: { x: 0, y: -1 }, down: { x: 0, y: 1 }, left: { x: -1, y: 0 }, right: { x: 1, y: 0 } }
const same = (a: Cell, b: Cell) => a.x === b.x && a.y === b.y

class Snake implements Game {
  score = 0
  over: Game['over'] = null
  private body: Cell[] = [4, 3, 2].map((x) => ({ x, y: 7 }))
  private heading: Cell = { x: 1, y: 0 }
  /** Turns asked for but not yet taken: two quick presses make a U-turn instead of losing one */
  private turns: Cell[] = []
  private apple: Cell = { x: 12, y: 7 }
  private wait = 0

  constructor(private env: GameEnv) {}

  step({ pressed }: Input) {
    pressed.forEach((button) => {
      const turn = TURNS[button]
      if (turn && this.turns.length < 2) this.turns.push(turn)
    })
    this.wait += TICK
    // Faster with every apple, down to a floor
    if (this.wait < Math.max(0.065, 0.15 - this.score * 0.003)) return
    this.wait = 0
    this.crawl()
  }

  private crawl() {
    const turn = this.turns.shift()
    // Straight back into its own neck is ignored
    if (turn && turn.x !== -this.heading.x) this.heading = turn
    const head = { x: this.body[0].x + this.heading.x, y: this.body[0].y + this.heading.y }
    const outside = head.x < 0 || head.y < 0 || head.x >= COLS || head.y >= ROWS
    // The tail's last cell is about to be vacated
    if (outside || this.body.slice(0, -1).some((c) => same(c, head))) {
      this.over = 'lost'
      this.env.sfx('buzz')
      return
    }
    this.body.unshift(head)
    if (same(head, this.apple)) this.eat()
    else this.body.pop()
  }

  private eat() {
    this.score += 1
    this.env.sfx('beep')
    const free = Array.from({ length: COLS * ROWS }, (_, i) => ({ x: i % COLS, y: Math.floor(i / COLS) })).filter((c) => !this.body.some((b) => same(b, c)))
    if (free.length === 0) {
      this.over = 'won'
      this.env.sfx('chime')
      return
    }
    this.apple = free[Math.floor(this.env.random() * free.length)]
  }

  draw(ctx: CanvasRenderingContext2D) {
    clear(ctx)
    for (let i = 0; i < COLS * ROWS; i += 1) {
      const [x, y] = [i % COLS, Math.floor(i / COLS)]
      if ((x + y) % 2) rect(ctx, x * CELL, y * CELL, CELL, CELL, '#0f2530')
    }
    rect(ctx, this.apple.x * CELL + 3, this.apple.y * CELL + 4, 10, 10, INK.red)
    rect(ctx, this.apple.x * CELL + 8, this.apple.y * CELL + 1, 3, 4, INK.green)
    this.body.forEach((c, i) => rect(ctx, c.x * CELL + 1, c.y * CELL + 1, CELL - 2, CELL - 2, i ? (i % 2 ? '#2fc76a' : '#39d976') : INK.green))
    const eye = { x: this.body[0].x * CELL + 6 + this.heading.x * 4, y: this.body[0].y * CELL + 6 + this.heading.y * 4 }
    rect(ctx, eye.x, eye.y, 4, 4, INK.black)
  }
}

export const snake: GameDef = {
  id: 'snake',
  title: 'Snake',
  hint: 'arrows · eat, grow, do not bite yourself',
  icon: (ctx) => {
    ;[[8, 22], [14, 22], [20, 22], [20, 16], [20, 10], [26, 10], [32, 10]].forEach(([x, y]) => rect(ctx, x, y, 5, 5, INK.green))
    rect(ctx, 38, 22, 5, 5, INK.red)
  },
  create: (env) => new Snake(env),
}

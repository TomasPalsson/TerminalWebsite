import { INK, clamp, clear, disc, rect, text } from './draw'
import { DX, DY, LEVELS, Board, parse, type Level } from './cratesParts'
import { FIELD, TICK, type Button, type Game, type GameDef, type GameEnv, type Input } from './game'

const DIRS: Button[] = ['left', 'right', 'up', 'down']
const TOP = 18
const BOTTOM = 14
const AREA = FIELD.h - TOP - BOTTOM
const FIRST_REPEAT = 0.22
const REPEAT = 0.1
const RESTART_HOLD = 0.7
const CLEAR_TIME = 0.95
const WIN_TIME = 1.5
const INTRO_TIME = 0.35
const SLIDE = 1 - Math.exp(-TICK * 28)
const POINTS = 100

type Spark = { x: number; y: number; vx: number; vy: number; life: number; color: string }

class Crates implements Game {
  score = 0
  over: Game['over'] = null
  private index = 0
  private level: Level = parse(LEVELS[0])
  private board = new Board(this.level)
  private tile = 34
  /** Drawn positions in cells, chasing the real ones so everything slides */
  private px = 0
  private py = 0
  private vx: number[] = []
  private vy: number[] = []
  private squash: number[] = []
  private face = 3
  private bob = 0
  private heldDir = -1
  private repeat = 0
  private restartHeld = 0
  private clearT = 0
  private introT = 0
  private shake = 0
  private flash = 0
  private pushed = false
  private clock = 0
  private sparks: Spark[] = Array.from({ length: 48 }, () => ({ x: 0, y: 0, vx: 0, vy: 0, life: 0, color: INK.white }))

  constructor(private env: GameEnv) {
    this.load(0)
  }

  private load(index: number) {
    this.index = index
    this.level = parse(LEVELS[index])
    this.board = new Board(this.level)
    this.tile = Math.min(34, Math.floor(FIELD.w / this.level.w), Math.floor(AREA / this.level.h))
    this.snap()
  }

  private snap() {
    const { crates, player } = this.board
    this.px = player % this.level.w
    this.py = Math.floor(player / this.level.w)
    this.vx = crates.map((c) => c % this.level.w)
    this.vy = crates.map((c) => Math.floor(c / this.level.w))
    this.squash = crates.map(() => 0)
  }

  step(input: Input) {
    this.clock += TICK
    this.shake = Math.max(0, this.shake - TICK * 9)
    this.flash = Math.max(0, this.flash - TICK * 4)
    this.introT = Math.max(0, this.introT - TICK)
    this.slide()
    this.burst()
    if (this.clearT > 0) return this.finishing()
    if (this.restartHold(input)) return
    if (input.pressed.has('a')) this.undo()
    const dir = this.wantedDir(input)
    if (dir >= 0) this.move(dir)
  }

  /** Hold a to start the level again; true on the step it happens */
  private restartHold(input: Input) {
    if (!input.held.has('a')) {
      this.restartHeld = 0
      return false
    }
    this.restartHeld += TICK
    if (this.restartHeld < RESTART_HOLD) return false
    this.restartHeld = -1e9
    this.load(this.index)
    this.introT = INTRO_TIME
    this.env.sfx('whoosh')
    return true
  }

  /** A press moves at once; keeping it down walks on after a short wait */
  private wantedDir(input: Input) {
    const pressed = DIRS.findIndex((b) => input.pressed.has(b))
    if (pressed >= 0) {
      this.heldDir = pressed
      this.repeat = FIRST_REPEAT
      return pressed
    }
    const held = DIRS.findIndex((b) => input.held.has(b))
    if (held < 0 || held !== this.heldDir) {
      this.heldDir = held
      this.repeat = FIRST_REPEAT
      return -1
    }
    this.repeat -= TICK
    if (this.repeat > 0) return -1
    this.repeat = REPEAT
    return held
  }

  private move(dir: number) {
    this.face = dir
    const result = this.board.go(dir)
    if (result === 'blocked') {
      this.bump(dir)
      return
    }
    this.bob = 1
    if (result === 'walk') return
    this.pushed = true
    this.board.crates.forEach((cell, i) => {
      if (cell !== this.board.player + DX[dir] + DY[dir] * this.level.w) return
      this.squash[i] = 1
      const wasMark = this.level.marks[cell]
      this.dust(cell, dir, wasMark ? 9 : 3, wasMark ? INK.yellow : INK.brown)
      this.env.sfx(wasMark ? 'clink' : 'thud')
      if (wasMark) this.shake = Math.max(this.shake, 1.2)
    })
    if (this.board.solved()) this.solve()
  }

  /** Walking into a wall nudges you toward it, so it never feels like a dropped key */
  private bump(dir: number) {
    this.px += DX[dir] * 0.12
    this.py += DY[dir] * 0.12
    this.env.sfx('blop')
  }

  private undo() {
    const back = this.board.undo()
    if (!back) return
    this.face = back.dir ^ 1
    this.env.sfx('click')
    this.bob = 1
  }

  private solve() {
    this.score += POINTS
    this.clearT = this.index === LEVELS.length - 1 ? WIN_TIME : CLEAR_TIME
    this.shake = 3
    this.flash = 1
    this.env.sfx('chime')
    for (let i = 0; i < 30; i++) this.spawn(FIELD.w / 2, FIELD.h / 2, 160 * (this.env.random() + 0.2), this.env.random() * 6.28, [INK.green, INK.yellow, INK.pink, INK.blue][i % 4])
  }

  private finishing() {
    this.clearT -= TICK
    if (this.clearT > 0) return
    if (this.index === LEVELS.length - 1) {
      this.over = 'won'
      return
    }
    this.load(this.index + 1)
    this.introT = INTRO_TIME
  }

  private slide() {
    this.px += (this.board.player % this.level.w - this.px) * SLIDE
    this.py += (Math.floor(this.board.player / this.level.w) - this.py) * SLIDE
    this.bob = Math.max(0, this.bob - TICK * 7)
    this.board.crates.forEach((cell, i) => {
      this.vx[i] += (cell % this.level.w - this.vx[i]) * SLIDE
      this.vy[i] += (Math.floor(cell / this.level.w) - this.vy[i]) * SLIDE
      this.squash[i] = Math.max(0, this.squash[i] - TICK * 6)
    })
  }

  private spawn(x: number, y: number, speed: number, angle: number, color: string) {
    const s = this.sparks.find((p) => p.life <= 0)
    if (!s) return
    Object.assign(s, { x, y, vx: Math.cos(angle) * speed, vy: Math.sin(angle) * speed, life: 0.5 + this.env.random() * 0.3, color })
  }

  private dust(cell: number, dir: number, n: number, color: string) {
    const [x, y] = this.pixel(cell % this.level.w + 0.5, Math.floor(cell / this.level.w) + 0.5)
    for (let i = 0; i < n; i++) this.spawn(x, y, 30 + this.env.random() * 70, Math.atan2(DY[dir], DX[dir]) + (this.env.random() - 0.5) * 3, color)
  }

  private burst() {
    this.sparks.forEach((s) => {
      if (s.life <= 0) return
      s.life -= TICK
      s.x += s.vx * TICK
      s.y += s.vy * TICK
      s.vy += 200 * TICK
    })
  }

  /** Cell coordinates to picture units */
  private pixel(cx: number, cy: number): [number, number] {
    const { w, h } = this.level
    return [(FIELD.w - w * this.tile) / 2 + cx * this.tile, TOP + (AREA - h * this.tile) / 2 + cy * this.tile]
  }

  draw(ctx: CanvasRenderingContext2D) {
    clear(ctx, INK.black)
    ctx.save()
    const k = this.shake
    ctx.translate(Math.sin(this.clock * 90) * k, Math.cos(this.clock * 77) * k)
    this.drawFloor(ctx)
    this.drawMarks(ctx)
    this.drawCrates(ctx)
    this.drawPlayer(ctx)
    this.drawSparks(ctx)
    ctx.restore()
    if (this.flash > 0) {
      ctx.globalAlpha = this.flash * 0.35
      rect(ctx, 0, 0, FIELD.w, FIELD.h, INK.white)
      ctx.globalAlpha = 1
    }
    if (this.introT > 0) {
      ctx.globalAlpha = this.introT / INTRO_TIME
      rect(ctx, 0, TOP, FIELD.w, AREA, INK.black)
      ctx.globalAlpha = 1
    }
    this.drawHud(ctx)
  }

  private drawFloor(ctx: CanvasRenderingContext2D) {
    const { w, walls } = this.level
    const t = this.tile
    walls.forEach((wall, i) => {
      const [x, y] = this.pixel(i % w, Math.floor(i / w))
      if (!wall) return rect(ctx, x, y, t, t, (i % w + Math.floor(i / w)) % 2 ? '#10303d' : '#0c2530')
      rect(ctx, x, y, t, t, INK.slate)
      rect(ctx, x, y, t, 2, INK.grey)
      rect(ctx, x, y + t - 3, t, 3, '#182c36')
      rect(ctx, x + Math.floor(t / 2), y + 5, 1, t - 10, '#182c36')
    })
  }

  private drawMarks(ctx: CanvasRenderingContext2D) {
    const { w, marks } = this.level
    const pulse = 0.5 + 0.5 * Math.sin(this.clock * 5)
    marks.forEach((mark, i) => {
      if (!mark) return
      const [x, y] = this.pixel(i % w + 0.5, Math.floor(i / w) + 0.5)
      disc(ctx, x, y, this.tile * (0.26 + pulse * 0.05), INK.yellow)
      disc(ctx, x, y, this.tile * 0.14, INK.night)
    })
  }

  private drawCrates(ctx: CanvasRenderingContext2D) {
    const t = this.tile
    this.board.crates.forEach((_, i) => {
      const [x, y] = this.pixel(this.vx[i], this.vy[i])
      const grow = this.squash[i] * 3
      const done = this.board.onMark(i)
      const pad = 2 - grow / 2
      rect(ctx, x + 1, y + t - 3, t - 2, 3, 'rgba(0,0,0,0.4)')
      rect(ctx, x + pad, y + pad, t - pad * 2, t - pad * 2 - 1, done ? '#2f9a58' : INK.brown)
      rect(ctx, x + pad + 2, y + pad + 2, t - pad * 2 - 4, t - pad * 2 - 5, done ? INK.green : INK.orange)
      rect(ctx, x + pad + 4, y + pad + 4, t - pad * 2 - 8, 2, done ? '#2f9a58' : INK.brown)
      rect(ctx, x + pad + 4, y + t - pad - 8, t - pad * 2 - 8, 2, done ? '#2f9a58' : INK.brown)
      rect(ctx, x + pad, y + t / 2 - 1, t - pad * 2, 2, done ? '#2f9a58' : INK.brown)
    })
  }

  private drawPlayer(ctx: CanvasRenderingContext2D) {
    const t = this.tile
    const [x, y] = this.pixel(this.px, this.py)
    const lift = Math.sin(this.bob * Math.PI) * 2
    const [fx, fy] = [DX[this.face] * 2, DY[this.face] * 2]
    rect(ctx, x + 4, y + t - 4, t - 8, 3, 'rgba(0,0,0,0.4)')
    rect(ctx, x + 4, y + 4 - lift, t - 8, t - 9, INK.blue)
    rect(ctx, x + 4, y + 4 - lift, t - 8, 3, INK.white)
    rect(ctx, x + t / 2 - 5 + fx, y + t / 2 - 3 - lift + fy, 3, 4, INK.black)
    rect(ctx, x + t / 2 + 2 + fx, y + t / 2 - 3 - lift + fy, 3, 4, INK.black)
  }

  private drawSparks(ctx: CanvasRenderingContext2D) {
    this.sparks.forEach((s) => {
      if (s.life > 0) rect(ctx, s.x - 1.5, s.y - 1.5, 3, 3, s.color)
    })
  }

  private drawHud(ctx: CanvasRenderingContext2D) {
    rect(ctx, 0, 0, FIELD.w, TOP - 2, INK.black)
    rect(ctx, 0, FIELD.h - BOTTOM, FIELD.w, BOTTOM, INK.black)
    text(ctx, `LEVEL ${this.index + 1}/${LEVELS.length}`, 6, 8, INK.green, 11, 'left')
    text(ctx, `MOVES ${this.board.history.length}`, FIELD.w / 2, 8, INK.grey, 11)
    text(ctx, `SCORE ${this.score}`, FIELD.w - 6, 8, INK.yellow, 11, 'right')
    const y = FIELD.h - BOTTOM / 2
    if (this.restartHeld > 0) {
      rect(ctx, 0, FIELD.h - 3, FIELD.w * clamp(this.restartHeld / RESTART_HOLD, 0, 1), 3, INK.red)
      return text(ctx, 'RESTARTING', FIELD.w / 2, y - 1, INK.red, 10)
    }
    const first = this.index === 0 && !this.pushed
    text(ctx, first ? 'PUSH THE CRATE ONTO THE MARK' : 'A UNDO  ·  HOLD A RESTART', FIELD.w / 2, y, first ? INK.yellow : INK.grey, 10)
  }
}

export const crates: GameDef = {
  id: 'crates',
  title: 'Crates',
  hint: 'arrows push · a undo · hold a restart',
  icon: (ctx) => {
    rect(ctx, 0, 0, 48, 36, INK.night)
    rect(ctx, 0, 30, 48, 6, INK.slate)
    disc(ctx, 38, 22, 6, INK.yellow)
    disc(ctx, 38, 22, 3, INK.night)
    rect(ctx, 17, 11, 17, 17, INK.brown)
    rect(ctx, 19, 13, 13, 13, INK.orange)
    rect(ctx, 17, 19, 17, 2, INK.brown)
    rect(ctx, 5, 14, 8, 14, INK.blue)
    rect(ctx, 5, 14, 8, 3, INK.white)
    rect(ctx, 8, 19, 2, 3, INK.black)
  },
  create: (env) => new Crates(env),
}

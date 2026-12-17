import { INK, rect } from './draw'
import { FIELD, TICK, type Button, type Game, type GameDef, type GameEnv, type Input } from './game'
import {
  CELL, PENS, PEN_W, START_ROW, penLeft, rowY, hit, makeLane, onFloe, drawBoard, drawHud, drawLane, sheep, Particles,
  type Lane,
} from './crossingParts'

export const MAX_LEVEL = 8
const HOP = 0.09
const DEATH = 0.9
const HALF = 4
const START_X = FIELD.w / 2
/** River rows 1-4, road rows 6-11; the median and the pens are not lanes */
const LANE_ROWS = [1, 2, 3, 4, 6, 7, 8, 9, 10, 11]

const FACING: Partial<Record<Button, { dx: number; dy: number }>> = { up: { dx: 0, dy: -1 }, down: { dx: 0, dy: 1 }, left: { dx: -1, dy: 0 }, right: { dx: 1, dy: 0 } }

/** Seconds to bring one sheep home; shrinks as levels climb */
export const timeFor = (level: number) => Math.max(16, 32 - level * 1.5)

/** Which pen a sheep at x is over, or -1 for the hedge between */
export const penAt = (x: number) => {
  for (let i = 0; i < PENS; i++) if (x >= penLeft(i) + 2 && x <= penLeft(i) + PEN_W - 2) return i
  return -1
}

type Death = { kind: 'squash' | 'sink'; t: number }

export class Crossing implements Game {
  score = 0
  over: Game['over'] = null
  lives = 3
  level = 1
  pens: boolean[] = Array.from({ length: PENS }, () => false)
  lanes: Lane[]
  x = START_X
  row = START_ROW
  time = timeFor(1)
  death: Death | null = null
  private best = START_ROW
  private from = { x: START_X, row: START_ROW }
  private face = FACING.up!
  private hopT = 1
  private land = 0
  private queued: Button | null = null
  /** Seconds since this level or life began: traffic eases in over the first two */
  private clock = 0
  private flash = 0
  private shake = 0
  private sparks = new Particles()

  constructor(private env: GameEnv) {
    this.lanes = this.build()
  }

  private build() {
    return LANE_ROWS.map((r) => makeLane(r, this.level, this.env.random))
  }

  private calm = () => Math.min(1, 0.4 + this.clock * 0.3)
  private laneOf = (row: number) => this.lanes.find((l) => l.row === row)

  step(input: Input) {
    this.clock += TICK
    this.hopT = Math.min(1, this.hopT + TICK / HOP)
    this.land = Math.max(0, this.land - TICK)
    this.flash = Math.max(0, this.flash - TICK)
    this.shake = Math.max(0, this.shake - TICK)
    this.sparks.update()
    const speed = this.calm() * TICK
    this.lanes.forEach((l) => (l.phase += l.speed * speed))
    if (this.death) return this.mourn()
    const asked = this.ask(input)
    if (asked) this.queued = asked
    if (this.queued && this.hopT >= 1) {
      this.go(this.queued)
      this.queued = null
    }
    if (this.death || this.over) return
    this.ride(speed)
    this.time -= TICK
    if (this.time <= 0) this.die('sink')
    else this.check()
  }

  /** The direction a press means. A click or tap steers toward the pointer. */
  private ask({ pressed, pointer }: Input): Button | null {
    let asked: Button | null = null
    pressed.forEach((b) => {
      if (b !== 'a') asked = b
    })
    if (asked || !pressed.has('a')) return asked
    if (!pointer) return 'up'
    const dx = pointer.x - this.x
    const dy = pointer.y - (rowY(this.row) + CELL / 2)
    if (Math.abs(dx) > Math.abs(dy) && Math.abs(dx) > CELL / 2) return dx < 0 ? 'left' : 'right'
    return dy > 0 ? 'down' : 'up'
  }

  private go(button: Button) {
    const face = FACING[button]
    if (!face) return
    const row = this.row + face.dy
    let x = Math.max(8, Math.min(FIELD.w - 8, this.x + face.dx * CELL))
    const blocked = row < 0 || row > START_ROW || (face.dx !== 0 && x === this.x)
    const pen = row === 0 ? penAt(x) : 0
    if (blocked || pen < 0 || (row === 0 && this.pens[pen])) {
      this.env.sfx('blop')
      this.sparks.burst(this.x + face.dx * 6, rowY(this.row) + 8 + face.dy * 6, 3, INK.grey, this.env.random, 30)
      return
    }
    if (row === 0) x = penLeft(pen) + PEN_W / 2
    this.from = { x: this.x, row: this.row }
    this.face = face
    this.x = x
    this.row = row
    this.hopT = 0
    this.land = 0.12
    this.env.sfx('blip')
    if (row < this.best) {
      this.best = row
      this.score += 10
    }
    if (row === 0) this.fill(pen)
    else if (this.laneOf(row)?.river === false) this.sparks.burst(x, rowY(row) + 14, 2, INK.grey, this.env.random, 24)
  }

  private fill(pen: number) {
    this.pens[pen] = true
    this.score += 50 + Math.floor(this.time) * 2
    this.flash = 0.25
    this.env.sfx('clink')
    this.sparks.burst(this.x, rowY(0) + 8, 14, INK.yellow, this.env.random, 80)
    if (this.pens.every(Boolean)) return this.levelUp()
    this.respawn()
  }

  private levelUp() {
    this.score += 100
    this.env.sfx('chime')
    if (this.level >= MAX_LEVEL) {
      this.over = 'won'
      return
    }
    this.level += 1
    this.pens.fill(false)
    this.lanes = this.build()
    this.flash = 0.5
    this.respawn()
  }

  private respawn() {
    this.x = START_X
    this.row = START_ROW
    this.from = { x: START_X, row: START_ROW }
    this.best = START_ROW
    this.hopT = 1
    this.time = timeFor(this.level)
    this.clock = 0
    this.face = FACING.up!
  }

  /** Floes carry the sheep along with them */
  private ride(speed: number) {
    const lane = this.laneOf(this.row)
    if (lane?.river) this.x += lane.dir * lane.speed * speed
  }

  private check() {
    const lane = this.laneOf(this.row)
    if (!lane) return
    if (lane.river) {
      if (this.x < 4 || this.x > FIELD.w - 4 || !onFloe(lane, this.x)) this.die('sink')
    } else if (hit(lane, this.x, HALF)) this.die('squash')
  }

  private die(kind: Death['kind']) {
    this.lives -= 1
    this.death = { kind, t: 0 }
    this.shake = 0.3
    this.queued = null
    this.env.sfx(kind === 'squash' ? 'thud' : 'whoosh')
    const color = kind === 'squash' ? INK.red : INK.blue
    this.sparks.burst(this.x, rowY(this.row) + 8, 16, color, this.env.random, 90)
  }

  /** The death plays out before the next sheep (or the end) */
  private mourn() {
    if (!this.death) return
    this.death.t += TICK
    if (this.death.t < DEATH) return
    this.death = null
    if (this.lives <= 0) {
      this.over = 'lost'
      this.env.sfx('buzz')
    } else this.respawn()
  }

  draw(ctx: CanvasRenderingContext2D) {
    ctx.save()
    const amp = this.shake * 14
    ctx.translate(Math.sin(this.clock * 90) * amp, Math.cos(this.clock * 70) * amp)
    drawBoard(ctx, this.clock, this.pens)
    this.lanes.forEach((l) => drawLane(ctx, l))
    this.drawSheep(ctx)
    this.sparks.draw(ctx)
    ctx.restore()
    if (this.flash > 0) {
      ctx.globalAlpha = Math.min(0.5, this.flash)
      rect(ctx, 0, 0, FIELD.w, FIELD.h, INK.white)
      ctx.globalAlpha = 1
    }
    drawHud(ctx, { score: this.score, lives: this.lives, level: this.level, timeLeft: this.time / timeFor(this.level), clock: this.clock })
  }

  private drawSheep(ctx: CanvasRenderingContext2D) {
    const p = this.hopT
    const x = this.from.x + (this.x - this.from.x) * p
    const y = rowY(this.from.row + (this.row - this.from.row) * p) + CELL / 2
    if (this.death) {
      const q = this.death.t / DEATH
      if (this.death.kind === 'squash') sheep(ctx, x, y + 4, 1.5, 0.25, 0, -1)
      else if (q < 0.7) sheep(ctx, x, y + q * 6, 1 - q, 1 - q, this.face.dx, this.face.dy)
      return
    }
    const lift = Math.sin(Math.PI * p) * 5
    const squash = this.land / 0.12
    rect(ctx, x - 4, y + 6, 8, 2, 'rgba(0,0,0,0.3)')
    sheep(ctx, x, y - lift, 1 + 0.25 * squash - 0.1 * lift / 5, 1 - 0.25 * squash + 0.15 * lift / 5, this.face.dx, this.face.dy)
  }
}

export const crossing: GameDef = {
  id: 'crossing',
  title: 'Crossing',
  hint: 'arrows hop · dodge cars, ride the ice, fill the pens',
  icon: (ctx) => {
    rect(ctx, 0, 0, 48, 36, '#1f6b3a')
    rect(ctx, 0, 0, 48, 11, '#123f66')
    rect(ctx, 20, 3, 20, 6, '#d9f1fa')
    rect(ctx, 0, 11, 48, 13, '#2a3640')
    rect(ctx, 4, 17, 8, 2, '#51636e')
    rect(ctx, 20, 17, 8, 2, '#51636e')
    rect(ctx, 36, 17, 8, 2, '#51636e')
    rect(ctx, 3, 12, 16, 5, INK.red)
    rect(ctx, 28, 18, 16, 5, INK.yellow)
    rect(ctx, 14, 26, 2, 4, INK.black)
    rect(ctx, 22, 26, 2, 4, INK.black)
    rect(ctx, 17, 24, 8, 7, INK.white)
    rect(ctx, 15, 25, 12, 5, INK.white)
    rect(ctx, 18, 21, 6, 4, '#3a3340')
  },
  create: (env) => new Crossing(env),
}

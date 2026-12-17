import { INK, clear, rect, text } from './draw'
import { FIELD, TICK, type Button, type Game, type GameDef, type GameEnv, type Input } from './game'
import {
  CELL, CELLS, DX, DY, ROWS, TOP, Grid, Sparks, behind, centre, chooseTurn, doomed, drawArena, drawStrip, drawTrail,
  type Dir, type Spot,
} from './trailsParts'

const WINS_NEEDED = 3
/** Seconds the player takes per cell; the computer starts slower and catches up round by round */
const PLAYER_STEP = 0.1
const cpuStep = (level: number) => 0.125 - level * 0.007
const BOOST_SPEED = 1.8
/** The reserve is 1: about 1.3 s of boost, and nine seconds to fill again */
const BOOST_DRAIN = 1 / 1.3
const BOOST_REFILL = 1 / 9
const BOOST_RESTART = 0.25
const COUNT_FIRST = 1.5
const COUNT_AFTER = 1.2
const TINTS = [INK.blue, INK.orange, INK.white, INK.yellow] as const
const KEYS: Partial<Record<Button, Dir>> = { up: 0, right: 1, down: 2, left: 3 }

export type Phase = 'count' | 'play' | 'crash'
type Brain = typeof chooseTurn

class Rider implements Spot {
  x = 0
  y = 0
  dir: Dir = 1
  acc = 0
  alive = true
  len = 0
  readonly trail = new Uint8Array(CELLS * 2)
  /** Turns asked for but not yet taken: two quick presses make a U-turn instead of losing one */
  readonly turns: Dir[] = []

  constructor(readonly who: number) {}

  place(at: Spot) {
    ;[this.x, this.y, this.dir, this.acc, this.alive, this.len] = [at.x, at.y, at.dir, 0, true, 0]
    this.turns.length = 0
    this.visit()
  }

  visit() {
    this.trail[this.len * 2] = this.x
    this.trail[this.len * 2 + 1] = this.y
    this.len += 1
  }

  ask(turn: Dir) {
    const from = this.turns[this.turns.length - 1] ?? this.dir
    if (turn !== from && turn !== behind(from) && this.turns.length < 2) this.turns.push(turn)
  }
}

/** Best of five light-cycle rounds against the television's rider */
export class Duel implements Game {
  score = 0
  over: Game['over'] = null
  wins = [0, 0]
  phase: Phase = 'count'
  reserve = 1
  boosting = false
  /** Rounds played, draws included */
  played = 0
  readonly player = new Rider(1)
  readonly cpu = new Rider(2)
  private grid = new Grid()
  private sparks = new Sparks()
  private time = 0
  private timer = 0
  private lastCount = 4
  private spent = false
  private shake = 0
  private flash = 0
  private pop = [0, 0]
  private verdict = ''
  private hold = 0

  constructor(private env: GameEnv, private brain: Brain = chooseTurn) {
    this.startRound()
  }

  private get level() {
    return Math.min(4, this.wins[0] + this.wins[1])
  }

  /** Puts both riders on their marks and starts the countdown */
  arrange(player: Spot, cpu: Spot) {
    this.grid.clear()
    ;[this.player, this.cpu].forEach((r, i) => {
      r.place(i ? cpu : player)
      this.grid.mark(r.x, r.y, r.who)
    })
    ;[this.phase, this.timer, this.lastCount, this.reserve, this.boosting, this.spent] = ['count', 0, 4, 1, false, false]
  }

  private startRound() {
    // The computer starts across the arena and heads for the middle rows, not at the player
    const high = this.env.random() < 0.5
    this.arrange({ x: 5, y: 13, dir: 1 }, { x: 34, y: high ? 7 : 20, dir: high ? 2 : 0 })
  }

  step({ pressed, held }: Input) {
    this.time += TICK
    this.sparks.update(TICK)
    this.shake = Math.max(0, this.shake - TICK)
    this.flash = Math.max(0, this.flash - TICK)
    this.pop = this.pop.map((p) => Math.max(0, p - TICK * 2.5))
    if (this.phase !== 'crash') pressed.forEach((b) => KEYS[b] !== undefined && this.player.ask(KEYS[b]))
    if (this.phase === 'count') this.counting()
    else if (this.phase === 'play') this.playing(held.has('a'))
    else this.settling()
  }

  private counting() {
    this.timer += TICK
    const length = this.played ? COUNT_AFTER : COUNT_FIRST
    const n = Math.ceil((length - this.timer) / (length / 3))
    if (n < this.lastCount && n > 0) this.env.sfx('blip')
    this.lastCount = n
    if (this.timer < length) return
    this.phase = 'play'
    this.timer = 0
    this.env.sfx('beep')
  }

  private playing(wantBoost: boolean) {
    this.timer += TICK
    this.updateBoost(wantBoost)
    const movers = [this.player, this.cpu].filter((r) => (r.acc += TICK) >= this.interval(r))
    movers.forEach((r) => {
      r.acc -= this.interval(r)
      r.dir = r === this.player ? (r.turns.shift() ?? r.dir) : this.brain(this.grid, r, this.player, this.level, this.env.random)
    })
    const dead = doomed(this.grid, movers)
    movers.forEach((r, i) => {
      if (dead[i]) return
      r.x += DX[r.dir]
      r.y += DY[r.dir]
      r.visit()
      this.grid.mark(r.x, r.y, r.who)
    })
    const crashed = movers.filter((_, i) => dead[i])
    if (crashed.length) this.crash(crashed)
  }

  private interval(r: Rider) {
    return r === this.player ? PLAYER_STEP / (this.boosting ? BOOST_SPEED : 1) : cpuStep(this.level)
  }

  private updateBoost(want: boolean) {
    if (this.spent && this.reserve >= BOOST_RESTART) this.spent = false
    const was = this.boosting
    this.boosting = want && !this.spent && this.reserve > 0
    if (!this.boosting) {
      this.reserve = Math.min(1, this.reserve + BOOST_REFILL * TICK)
      return
    }
    this.reserve -= BOOST_DRAIN * TICK
    if (this.reserve <= 0) [this.reserve, this.spent, this.boosting] = [0, true, false]
    if (!was && this.boosting) this.env.sfx('whoosh')
    this.sparkTrail()
  }

  /** Embers behind the player's cycle while it burns the reserve */
  private sparkTrail() {
    const p = centre(this.player.x, this.player.y)
    const d = this.player.dir
    const r = this.env.random
    this.sparks.emit(p.x - DX[d] * 4, p.y - DY[d] * 4, -DX[d] * 40 + (r() - 0.5) * 50, -DY[d] * 40 + (r() - 0.5) * 50, 0.3, r() < 0.5 ? 0 : 2)
  }

  private crash(crashed: Rider[]) {
    this.phase = 'crash'
    this.timer = 0
    this.shake = 0.4
    this.flash = 0.22
    this.boosting = false
    this.env.sfx('thud')
    crashed.forEach((r) => {
      r.alive = false
      const p = centre(r.x, r.y)
      this.sparks.burst(p.x + DX[r.dir] * 4, p.y + DY[r.dir] * 4, 46, 150, r === this.player ? 0 : 1, this.env.random)
      this.sparks.burst(p.x, p.y, 14, 90, 2, this.env.random)
    })
    this.played += 1
    this.judge()
  }

  private judge() {
    const [me, them] = [this.player.alive, this.cpu.alive]
    if (me === them) this.verdict = 'DRAW  REPLAY'
    else if (me) this.winRound()
    else this.loseRound()
    this.hold = Math.max(...this.wins) >= WINS_NEEDED ? 1.9 : 1.4
  }

  private winRound() {
    this.verdict = 'ROUND WON'
    this.wins[0] += 1
    this.pop[0] = 1
    this.score += 100 + this.level * 25 + Math.floor(this.timer)
    if (this.wins[0] >= WINS_NEEDED) this.score += 300
  }

  private loseRound() {
    this.verdict = 'ROUND LOST'
    this.wins[1] += 1
    this.pop[1] = 1
    this.env.sfx('buzz')
  }

  private settling() {
    this.timer += TICK
    if (this.timer < this.hold) return
    if (Math.max(...this.wins) < WINS_NEEDED) return this.startRound()
    this.over = this.wins[0] >= WINS_NEEDED ? 'won' : 'lost'
    this.env.sfx(this.over === 'won' ? 'chime' : 'buzz')
  }

  draw(ctx: CanvasRenderingContext2D) {
    clear(ctx, INK.black)
    ctx.save()
    const s = this.shake * 14
    ctx.translate(Math.sin(this.time * 97) * s, Math.cos(this.time * 83) * s)
    drawArena(ctx)
    this.drawRiders(ctx)
    this.sparks.draw(ctx, TINTS)
    ctx.restore()
    if (this.flash > 0) {
      ctx.globalAlpha = (this.flash / 0.22) * 0.35
      rect(ctx, 0, TOP, FIELD.w, FIELD.h - TOP, INK.white)
      ctx.globalAlpha = 1
    }
    drawStrip(ctx, { wins: this.wins, pop: this.pop, reserve: this.reserve, boosting: this.boosting, spent: this.spent, score: this.score, time: this.time }, (v, x, c, a) => text(ctx, v, x, 8, c, 10, a))
    this.drawMessage(ctx)
  }

  private drawRiders(ctx: CanvasRenderingContext2D) {
    const blink = this.phase === 'crash' && this.timer < 0.3 && Math.floor(this.timer * 24) % 2 === 0
    ;[this.player, this.cpu].forEach((r, i) => {
      drawTrail(ctx, r.trail, r.len, TINTS[i], blink && !r.alive)
      if (!r.alive) return
      const p = centre(r.x, r.y)
      // The cycle stretches along its heading while boosting
      const long = r === this.player && this.boosting ? 18 : 12
      const [w, h] = r.dir % 2 ? [long, 12] : [12, long]
      ctx.globalAlpha = 0.4
      rect(ctx, p.x - w / 2, p.y - h / 2, w, h, TINTS[i])
      ctx.globalAlpha = 1
      rect(ctx, p.x - 4, p.y - 4, 8, 8, TINTS[i])
      rect(ctx, p.x - 2, p.y - 2, 4, 4, INK.white)
    })
  }

  private drawMessage(ctx: CanvasRenderingContext2D) {
    const mid = TOP + (ROWS * CELL) / 2
    if (this.phase === 'count') {
      const length = this.played ? COUNT_AFTER : COUNT_FIRST
      const third = length / 3
      const n = Math.max(1, Math.ceil((length - this.timer) / third))
      const grow = 1 - ((length - this.timer) % third) / third
      text(ctx, `ROUND ${this.wins[0] + this.wins[1] + 1}`, 160, mid - 30, INK.grey, 12)
      text(ctx, String(n), 160, mid + 6, INK.white, 24 + grow * 18)
    } else if (this.phase === 'play' && this.timer < 0.5) {
      text(ctx, 'GO', 160, mid, INK.green, 36 - this.timer * 20)
    } else if (this.phase === 'crash' && this.timer > 0.45) {
      rect(ctx, 0, mid - 14, FIELD.w, 28, INK.black)
      text(ctx, this.verdict, 160, mid, this.verdict === 'ROUND WON' ? INK.green : this.verdict === 'ROUND LOST' ? INK.red : INK.yellow, 18)
    }
    if (this.played === 0 && (this.phase === 'count' || this.timer < 3)) {
      text(ctx, 'ARROWS STEER   A BOOST', 160, FIELD.h - 14, INK.white, 10)
    }
  }
}

function drawIcon(ctx: CanvasRenderingContext2D) {
  const ribbon = (points: number[][], color: string) => {
    ;[[6, 0.25, color], [3, 1, color], [1, 1, INK.white]].forEach(([w, a, c]) => {
      ctx.globalAlpha = a as number
      ctx.strokeStyle = c as string
      ctx.lineWidth = w as number
      ctx.beginPath()
      points.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)))
      ctx.stroke()
    })
    ctx.globalAlpha = 1
  }
  ribbon([[3, 29], [20, 29], [20, 13], [31, 13]], INK.blue)
  ribbon([[45, 6], [37, 6], [37, 24], [26, 24]], INK.orange)
  rect(ctx, 30, 11, 5, 5, INK.white)
  rect(ctx, 23, 22, 5, 5, INK.white)
  rect(ctx, 33, 17, 2, 2, INK.yellow)
}

export const trails: GameDef = {
  id: 'trails',
  title: 'Trails',
  hint: 'arrows steer · a boosts · first to 3 rounds',
  icon: drawIcon,
  create: (env) => new Duel(env),
}

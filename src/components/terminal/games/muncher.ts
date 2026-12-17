import { INK, clear, rect, text } from './draw'
import { TICK, type Button, type Game, type GameDef, type GameEnv, type Input } from './game'
import {
  COLS, DIRS, EXIT, EXIT_FIELD, HOME, HOME_FIELD, OY, START, TUNNEL_ROW, Effects, Mover, cellX, cellY, drawChomper, drawDots,
  drawStrip, drawWalls, drawWisp, freshDots, ghostPoints, ghostTarget, levelRules, walk, type Dir,
} from './muncherParts'

const MUNCHER_SPEED = 7.2
const GHOST_COLORS = [INK.red, INK.pink, INK.blue, INK.orange]
const BUTTON_DIRS: Partial<Record<Button, Dir>> = { up: DIRS[0], left: DIRS[1], down: DIRS[2], right: DIRS[3] }
const READY = 2
const idx = (m: Mover) => m.cy * COLS + m.cx

type Mode = 'pen' | 'leaving' | 'active' | 'eyes'
type Phase = 'ready' | 'play' | 'dying' | 'clear'

class Ghost extends Mover {
  mode: Mode = 'pen'
  scared = false
  /** Seconds until it leaves the pen */
  delay = 0
  constructor(public kind: number, cx: number, cy: number) {
    super(cx, cy)
  }
}

export class MuncherGame implements Game {
  score = 0
  over: Game['over'] = null
  private lives = 3
  private level = 1
  private phase: Phase = 'ready'
  private wait = READY
  private time = 0
  private dots: Uint8Array
  private left: number
  private muncher = new Mover(START.x, START.y)
  private facing: Dir = DIRS[1]
  private want: Dir | null = null
  private ghosts: Ghost[] = []
  private scatter = true
  private modeLeft = 0
  private fright = 0
  private chain = 0
  private hold = 0
  private shake = 0
  private flash = 0
  private flashColor: string = INK.white
  private squash = 0
  private nextLife = 5000
  private effects = new Effects()

  constructor(private env: GameEnv, dots: Uint8Array = freshDots()) {
    this.dots = dots
    this.left = dots.reduce((n, d) => n + (d ? 1 : 0), 0)
    this.resetActors()
  }

  /** For the tests: where the muncher is, who is afraid, how it stands */
  get cell(): Dir { return { x: this.muncher.cx, y: this.muncher.cy } }
  get spare() { return this.lives }
  get stage() { return this.level }
  get state() { return this.phase }
  get afraid() { return this.ghosts.filter((g) => g.scared).length }

  private resetActors() {
    this.muncher = new Mover(START.x, START.y)
    this.muncher.dx = -1
    this.facing = DIRS[1]
    this.want = null
    const rules = levelRules(this.level)
    this.ghosts = [[0, EXIT.x, EXIT.y], [1, HOME.x, HOME.y], [2, HOME.x - 1, HOME.y], [3, HOME.x + 1, HOME.y]].map(([kind, x, y]) => {
      const g = new Ghost(kind, x, y)
      g.delay = rules.release[kind]
      return g
    })
    this.ghosts[0].mode = 'active'
    this.ghosts[0].dx = -1
    this.scatter = true
    this.modeLeft = rules.scatter
    this.fright = 0
    this.wait = READY
    this.phase = 'ready'
  }

  step(input: Input) {
    this.time += TICK
    this.effects.update(TICK)
    this.shake = Math.max(0, this.shake - TICK * 2.5)
    this.flash = Math.max(0, this.flash - TICK * 4)
    this.squash = Math.max(0, this.squash - TICK * 5)
    if (this.phase === 'dying' || this.phase === 'clear') return this.finishing()
    this.readInput(input)
    if (this.phase === 'ready') {
      this.wait -= TICK
      if (this.wait <= 0) this.phase = 'play'
      return
    }
    if (this.hold > 0) this.hold -= TICK
    else this.play()
  }

  private finishing() {
    this.wait -= TICK
    if (this.wait > 0) return
    if (this.phase === 'clear') {
      this.level += 1
      this.dots = freshDots()
      this.left = this.dots.reduce((n, d) => n + (d ? 1 : 0), 0)
      this.resetActors()
    } else if (this.lives > 0) this.resetActors()
    else this.over = 'lost'
  }

  private readInput({ pressed, held, pointer }: Input) {
    pressed.forEach((b) => {
      const dir = BUTTON_DIRS[b]
      if (dir) this.steer(dir)
    })
    if (!this.want) held.forEach((b) => BUTTON_DIRS[b] && this.steer(BUTTON_DIRS[b]))
    if (pointer?.down) {
      const [dx, dy] = [pointer.x - cellX(this.muncher.x), pointer.y - cellY(this.muncher.y)]
      if (Math.hypot(dx, dy) > 8) this.steer(Math.abs(dx) > Math.abs(dy) ? (dx < 0 ? DIRS[1] : DIRS[3]) : dy < 0 ? DIRS[0] : DIRS[2])
    }
  }

  /** Turns are remembered until a corner allows them; a turn just after a corner still counts */
  private steer(dir: Dir) {
    this.want = dir
    const m = this.muncher
    if (m.dx === -dir.x && m.dy === -dir.y && (m.dx || m.dy)) m.reverse()
    else if ((m.dx !== dir.x || m.dy !== dir.y) && (m.dx || m.dy) && m.prog < 0.35 && walk(m.cx + dir.x, m.cy + dir.y, false)) {
      m.dx = dir.x
      m.dy = dir.y
      m.prog = 0
    }
  }

  private play() {
    const rules = levelRules(this.level)
    this.runClocks(rules)
    this.muncher.advance(MUNCHER_SPEED * TICK, () => this.decideMuncher())
    if (this.muncher.dx || this.muncher.dy) this.facing = { x: this.muncher.dx, y: this.muncher.dy }
    this.eat()
    if (this.collide()) return
    this.ghosts.forEach((g) => this.moveGhost(g, rules.ghostSpeed))
    this.collide()
  }

  private runClocks(rules: ReturnType<typeof levelRules>) {
    if (this.fright > 0) {
      this.fright -= TICK
      if (this.fright <= 0) this.ghosts.forEach((g) => (g.scared = false))
      return
    }
    this.modeLeft -= TICK
    if (this.modeLeft > 0) return
    this.scatter = !this.scatter
    this.modeLeft = this.scatter ? rules.scatter : rules.chase
    this.ghosts.forEach((g) => g.mode === 'active' && g.reverse())
  }

  private decideMuncher() {
    const m = this.muncher
    if (this.want && walk(m.cx + this.want.x, m.cy + this.want.y, false)) {
      m.dx = this.want.x
      m.dy = this.want.y
    } else if (!walk(m.cx + m.dx, m.cy + m.dy, false)) {
      m.dx = 0
      m.dy = 0
    }
  }

  private eat() {
    const m = this.muncher
    const [x, y] = m.prog >= 0.5 ? [m.cx + m.dx, m.cy + m.dy] : [m.cx, m.cy]
    if (x < 0 || x >= COLS) return
    const kind = this.dots[y * COLS + x]
    if (!kind) return
    this.dots[y * COLS + x] = 0
    this.left -= 1
    this.addScore(kind === 2 ? 50 : 10)
    if (kind === 2) this.powerUp()
    else {
      this.env.sfx(this.left % 2 ? 'blip' : 'blop')
      this.effects.burst(cellX(x), cellY(y), INK.yellow, 2, 40, this.env.random)
    }
    if (this.left === 0) {
      this.phase = 'clear'
      this.wait = 1.8
      this.env.sfx('chime')
      this.flash = 0.6
    }
  }

  private powerUp() {
    this.env.sfx('beep')
    this.fright = levelRules(this.level).fright
    this.chain = 0
    this.squash = 1
    this.effects.burst(cellX(this.muncher.x), cellY(this.muncher.y), INK.white, 14, 90, this.env.random)
    this.ghosts.forEach((g) => {
      if (g.mode === 'eyes') return
      g.scared = true
      if (g.mode === 'active') g.reverse()
    })
  }

  private addScore(points: number) {
    this.score += points
    if (this.score >= this.nextLife) {
      this.nextLife += 5000
      this.lives = Math.min(5, this.lives + 1)
      this.env.sfx('chime')
      this.effects.pop(cellX(10), cellY(9.5), '1UP')
    }
  }

  private speedOf(g: Ghost, base: number) {
    if (g.mode === 'eyes') return 13
    if (g.mode === 'leaving') return 4.5
    const tunnel = g.cy === TUNNEL_ROW && (g.x < 4 || g.x > COLS - 5)
    if (tunnel) return 3
    if (g.scared) return 3.6
    // The chaser hurries when few dots are left
    return g.kind === 0 && this.left < 20 ? base + 0.6 : base
  }

  private moveGhost(g: Ghost, base: number) {
    if (g.mode === 'pen') {
      g.delay -= TICK
      if (g.delay <= 0) g.mode = 'leaving'
      return
    }
    g.advance(this.speedOf(g, base) * TICK, () => this.decideGhost(g))
  }

  private decideGhost(g: Ghost) {
    if (g.mode === 'eyes' && HOME_FIELD[idx(g)] === 0) {
      g.mode = 'pen'
      g.scared = false
      g.delay = 0.7
      g.dx = 0
      g.dy = 0
      return
    }
    if (g.mode === 'leaving' && EXIT_FIELD[idx(g)] === 0) g.mode = 'active'
    if (g.mode === 'eyes') this.descend(g, HOME_FIELD)
    else if (g.mode === 'leaving') this.descend(g, EXIT_FIELD)
    else this.roam(g)
  }

  /** Walks down a distance field: the way to the pen door, or home */
  private descend(g: Ghost, field: Int16Array) {
    let best = Infinity
    DIRS.forEach((d) => {
      const [x, y] = [g.cx + d.x, g.cy + d.y]
      if (x < 0 || x >= COLS || !walk(x, y, true)) return
      const v = field[y * COLS + x]
      if (v >= 0 && v < best) {
        best = v
        g.dx = d.x
        g.dy = d.y
      }
    })
  }

  private roam(g: Ghost) {
    const options = DIRS.filter((d) => !(d.x === -g.dx && d.y === -g.dy) && walk(g.cx + d.x, g.cy + d.y, false))
    if (options.length === 0) return g.reverse()
    let pick = options[0]
    if (g.scared) pick = options[Math.floor(this.env.random() * options.length)]
    else {
      const m = this.muncher
      const prey = { x: Math.round(m.x), y: Math.round(m.y) }
      const chaser = this.ghosts[0]
      const goal = ghostTarget(g.kind, this.scatter, { x: g.cx, y: g.cy }, prey, this.facing, { x: chaser.cx, y: chaser.cy })
      let best = Infinity
      options.forEach((d) => {
        const dist = (g.cx + d.x - goal.x) ** 2 + (g.cy + d.y - goal.y) ** 2
        if (dist < best) {
          best = dist
          pick = d
        }
      })
    }
    g.dx = pick.x
    g.dy = pick.y
  }

  /** True when the muncher was caught */
  private collide(): boolean {
    const m = this.muncher
    for (const g of this.ghosts) {
      if (g.mode === 'eyes' || g.mode === 'pen') continue
      if (Math.hypot(g.x - m.x, g.y - m.y) > 0.6) continue
      if (g.scared) this.devour(g)
      else {
        this.die()
        return true
      }
    }
    return false
  }

  private devour(g: Ghost) {
    const points = ghostPoints(this.chain)
    this.chain += 1
    this.addScore(points)
    g.mode = 'eyes'
    g.scared = false
    this.hold = 0.35
    this.shake = 0.6
    this.flash = 0.5
    this.flashColor = INK.blue
    this.squash = 1
    this.env.sfx('clink')
    this.effects.pop(cellX(g.x), cellY(g.y), String(points))
    this.effects.burst(cellX(g.x), cellY(g.y), INK.blue, 16, 110, this.env.random)
  }

  private die() {
    this.lives -= 1
    this.phase = 'dying'
    this.wait = 1.6
    this.shake = 1
    this.flash = 0.7
    this.flashColor = INK.red
    this.env.sfx('buzz')
    this.effects.burst(cellX(this.muncher.x), cellY(this.muncher.y), INK.yellow, 20, 100, this.env.random)
  }

  draw(ctx: CanvasRenderingContext2D) {
    clear(ctx, INK.black)
    ctx.save()
    const s = this.shake * 3
    ctx.translate(Math.sin(this.time * 83) * s, Math.cos(this.time * 71) * s)
    const flashing = this.phase === 'clear' && Math.floor(this.wait * 6) % 2 === 0
    drawWalls(ctx, flashing ? INK.white : INK.blue)
    drawDots(ctx, this.dots, this.time)
    if (this.phase !== 'clear' && !(this.phase === 'dying' && this.wait < 1.2)) this.ghosts.forEach((g) => this.drawGhost(ctx, g))
    this.drawMuncher(ctx)
    this.effects.draw(ctx)
    if (this.phase === 'ready') text(ctx, 'READY!', cellX(10), cellY(9), INK.yellow, 10)
    ctx.restore()
    if (this.flash > 0) {
      ctx.globalAlpha = Math.min(0.3, this.flash * 0.4)
      rect(ctx, 0, OY, 320, 240 - OY, this.flashColor)
      ctx.globalAlpha = 1
    }
    drawStrip(ctx, this.score, this.level, this.lives + (this.phase === 'dying' ? 1 : 0))
  }

  private drawGhost(ctx: CanvasRenderingContext2D, g: Ghost) {
    const bob = g.mode === 'pen' ? Math.sin(this.time * 8 + g.kind) * 1.5 : 0
    const flash = this.fright < 2 && Math.floor(this.time * 5) % 2 === 0
    const look = g.dx || g.dy ? { x: g.dx, y: g.dy } : DIRS[0]
    drawWisp(ctx, cellX(g.x), cellY(g.y) + bob, {
      color: GHOST_COLORS[g.kind], look, eyesOnly: g.mode === 'eyes', scared: g.scared, flash: g.scared && flash, feet: Math.floor(this.time * 8) % 2 === 0,
    })
  }

  private drawMuncher(ctx: CanvasRenderingContext2D) {
    const m = this.muncher
    const moving = m.dx !== 0 || m.dy !== 0
    let mouth = 0.08 + 0.5 * Math.abs(Math.sin(this.time * (moving ? 20 : 4)))
    if (this.phase === 'dying') mouth = Math.min(Math.PI, Math.max(0.2, ((1.2 - this.wait) / 1.0) * Math.PI))
    drawChomper(ctx, cellX(m.x), cellY(m.y), this.facing, mouth, this.squash)
  }
}

export const muncher: GameDef = {
  id: 'muncher',
  title: 'Muncher',
  hint: 'arrows · eat every dot, dodge the wisps',
  icon: (ctx) => {
    drawChomper(ctx, 30, 18, { x: 1, y: 0 }, 0.55, 0)
    drawWisp(ctx, 10, 17, { color: INK.red, look: { x: 1, y: 0 }, eyesOnly: false, scared: false, flash: false, feet: false })
    rect(ctx, 43, 17, 3, 3, INK.white)
  },
  create: (env) => new MuncherGame(env),
}

import type { Game, GameDef, GameEnv, Input } from './game'
import { TICK } from './game'
import { INK, clamp } from './draw'
import { BIRD_X, SEA, STACK_W, TOP, drawIcon, drawScene, type Scene, type Spark, type Stack } from './puffinParts'

const GRAVITY = 950
const FLAP = -265
const FALL_MAX = 340
const SPACING = 172
const BIRD_HALF = { w: 6, h: 5 }
const DEATH_TIME = 1
const START_Y = 112

/** Gap between a stack's halves: roomy at first, tightening to a floor that stays flyable */
export const gapFor = (score: number) => Math.max(64, 98 - score * 1.15)
/** Pixels per second the world moves */
export const speedFor = (score: number) => 92 + Math.min(score, 40) * 1.1
/** The biggest vertical jump between neighbouring gaps; shrinks so it stays in reach while time between stacks shortens */
export const maxShift = (score: number) => 62 - Math.min(score, 30) * 0.35

/** Where the next gap is centred: near the last one, never against the sea or the ceiling */
export function nextCenter(prev: number, gap: number, score: number, roll: number) {
  const lo = TOP + 12 + gap / 2
  const hi = SEA - 12 - gap / 2
  return clamp(prev + (roll * 2 - 1) * maxShift(score), lo, hi)
}

/** Does a bird at height y overlap this stack's solid parts? Forgiving: the box is smaller than the drawing */
export function hits(k: Stack, y: number) {
  if (BIRD_X + BIRD_HALF.w <= k.x || BIRD_X - BIRD_HALF.w >= k.x + STACK_W) return false
  return y - BIRD_HALF.h < k.gapY - k.gap / 2 || y + BIRD_HALF.h > k.gapY + k.gap / 2
}

class Puffin implements Game, Scene {
  score = 0
  over: Game['over'] = null
  t = 0
  scroll = 0
  started = false
  birdY = START_Y
  tilt = 0
  squash = 0
  wing = 0
  shake = 0
  flash = 0
  dead = false
  stacks: Stack[] = []
  sparks: Spark[] = Array.from({ length: 40 }, () => ({ x: 0, y: 0, vx: 0, vy: 0, life: 0, span: 1, color: INK.white, size: 2 }))
  private vy = 0
  private dyingFor = 0
  private nextSpark = 0
  private lastCenter = START_Y

  constructor(private env: GameEnv) {
    // The first stack is two and a bit seconds away: time to read the screen
    for (let i = 0; i < 4; i++) this.stacks.push(this.makeStack(BIRD_X + 92 * 2.3 + i * SPACING))
  }

  private makeStack(x: number): Stack {
    const gap = gapFor(this.score)
    const first = this.stacks.length === 0
    this.lastCenter = first ? START_Y : nextCenter(this.lastCenter, gap, this.score, this.env.random())
    return { x, gapY: this.lastCenter, gap, passed: false }
  }

  step({ pressed }: Input) {
    this.t += TICK
    this.squash = Math.max(0, this.squash - TICK * 6)
    this.wing = Math.max(0, this.wing - TICK)
    this.shake = Math.max(0, this.shake - TICK * 30)
    this.flash = Math.max(0, this.flash - TICK)
    this.moveSparks()
    if (this.dead) return this.dying()
    const flapped = pressed.has('a') || pressed.has('up')
    if (!this.started) {
      this.scroll += 30 * TICK
      this.birdY = START_Y + Math.sin(this.t * 4) * 4
      this.tilt = 0
      if (flapped) this.started = true
      else return
    }
    if (flapped) this.flap()
    this.fly()
    this.advance()
    this.judge()
  }

  private flap() {
    this.vy = FLAP
    this.squash = 1
    this.wing = 0.16
    this.env.sfx('blip')
    for (let i = 0; i < 3; i++) this.spark(BIRD_X - 8, this.birdY + 3, -40 - this.env.random() * 40, (this.env.random() - 0.3) * 40, 0.3, INK.white, 2)
  }

  private fly() {
    this.vy = Math.min(this.vy + GRAVITY * TICK, FALL_MAX)
    this.birdY += this.vy * TICK
    if (this.birdY < TOP) {
      this.birdY = TOP
      this.vy = Math.max(this.vy, 0)
    }
    this.tilt = clamp(this.vy / 700, -0.4, 0.8)
  }

  private advance() {
    const dx = speedFor(this.score) * TICK
    this.scroll += dx
    this.stacks.forEach((k) => (k.x -= dx))
    const first = this.stacks[0]
    if (first.x < -STACK_W - 10) {
      this.stacks.shift()
      this.stacks.push(this.makeStack(this.stacks[this.stacks.length - 1].x + SPACING))
    }
  }

  private judge() {
    for (const k of this.stacks) {
      if (hits(k, this.birdY)) return this.die(false)
      if (!k.passed && k.x + STACK_W < BIRD_X - BIRD_HALF.w) this.pass(k)
    }
    if (this.birdY + BIRD_HALF.h > SEA - 1) this.die(true)
  }

  private pass(k: Stack) {
    k.passed = true
    this.score += 1
    this.env.sfx(this.score % 10 === 0 ? 'chime' : 'beep')
    for (let i = 0; i < 8; i++) this.spark(BIRD_X + 12, k.gapY, (this.env.random() - 0.3) * 90, (this.env.random() - 0.5) * 90, 0.5, INK.yellow, 3)
  }

  private die(inSea: boolean) {
    this.dead = true
    this.shake = 6
    this.flash = 0.14
    this.vy = inSea ? 0 : -120
    this.env.sfx('thud')
    this.env.sfx('buzz')
    const color = inSea ? '#a5dff0' : INK.white
    for (let i = 0; i < 16; i++) this.spark(BIRD_X, this.birdY, (this.env.random() - 0.5) * 220, -this.env.random() * 160, 0.8, i % 3 ? color : INK.orange, 3)
  }

  private dying() {
    this.dyingFor += TICK
    this.vy = Math.min(this.vy + GRAVITY * TICK, FALL_MAX)
    this.birdY = Math.min(this.birdY + this.vy * TICK, SEA - 2)
    this.tilt += 9 * TICK
    if (this.dyingFor >= DEATH_TIME) this.over = 'lost'
  }

  private spark(x: number, y: number, vx: number, vy: number, span: number, color: string, size: number) {
    const p = this.sparks[this.nextSpark]
    this.nextSpark = (this.nextSpark + 1) % this.sparks.length
    Object.assign(p, { x, y, vx, vy, life: span, span, color, size })
  }

  private moveSparks() {
    this.sparks.forEach((p) => {
      if (p.life <= 0) return
      p.life -= TICK
      p.vy += 260 * TICK
      p.x += p.vx * TICK
      p.y += p.vy * TICK
    })
  }

  draw(ctx: CanvasRenderingContext2D) {
    drawScene(ctx, this)
  }
}

export const puffin: GameDef = {
  id: 'puffin',
  title: 'Puffin',
  hint: 'a / up / click · flap through the sea stacks',
  icon: drawIcon,
  create: (env) => new Puffin(env),
}

import { clamp } from './draw'
import { FIELD, TICK, type Game, type GameDef, type GameEnv, type Input } from './game'
import { drawIcon, drawScene, type Plat, type Scene, type Spark } from './hopperParts'

const GRAVITY = 700
const BOUNCE = 330
const SPRING = 560
const SPEED = 200
const ACCEL = 2000
/** How high a plain bounce goes: every ledge has to sit well inside this */
export const RISE = (BOUNCE * BOUNCE) / (2 * GRAVITY)
const MAX_DX = 64
const DEATH_TIME = 1
const LAVA_DELAY = 2.5

/** Biggest step up between ledges: easy at first, never past what a bounce reaches */
export const gapFor = (h: number) => 40 + (Math.min(h, 2400) / 2400) * 22
export const widthFor = (h: number) => 66 - (Math.min(h, 2400) / 2400) * 24
/** Units per second the lava climbs; it only really bites if you dawdle */
export const lavaRise = (h: number) => 14 + (Math.min(h, 3000) / 3000) * 24

/** Shortest signed way from a to b round the wrapping screen */
export function wrapDelta(a: number, b: number) {
  const d = (((b - a) % FIELD.w) + FIELD.w * 1.5) % FIELD.w - FIELD.w / 2
  return d
}

const wrapX = (x: number) => ((x % FIELD.w) + FIELD.w) % FIELD.w

/** Did a fall from prevFeet to feet cross this ledge's top while over it? */
export function landed(prevFeet: number, feet: number, dx: number, p: Pick<Plat, 'y' | 'w'>) {
  return prevFeet >= p.y - 0.01 && feet <= p.y && Math.abs(dx) <= p.w / 2 + 9
}

const blank = (x: number, y: number, w: number, kind: Plat['kind']): Plat => ({ x, y, w, kind, base: x, amp: 0, phase: 0, speed: 0, crack: -1, broken: false, fall: 0, press: 0 })

/** The next ledge of the climb: reachable from the last one by construction */
export function nextPlatform(prevX: number, prevH: number, roll: () => number): Plat {
  const h = prevH + 30 + roll() * (gapFor(prevH) - 30)
  const kindRoll = roll()
  const moveP = clamp((h - 700) / 3000, 0, 0.3)
  const crumbleP = clamp((h - 500) / 3000, 0, 0.3)
  const springP = h > 100 ? 0.07 : 0
  const kind: Plat['kind'] = kindRoll < springP ? 'spring' : kindRoll < springP + moveP ? 'moving' : kindRoll < springP + moveP + crumbleP ? 'crumble' : 'rock'
  // A swinging ledge is reached at its middle, so its distance is trimmed by the swing
  const dx = (roll() * 2 - 1) * (kind === 'moving' ? MAX_DX * 0.5 : MAX_DX)
  const p = blank(wrapX(prevX + dx), h, widthFor(h) * (0.85 + roll() * 0.3), kind)
  if (kind === 'moving') Object.assign(p, { amp: 22 + roll() * 8, phase: roll() * 6.28, speed: 1 + roll() * 0.8 })
  return p
}

export class Hopper implements Game, Scene {
  score = 0
  over: Game['over'] = null
  t = 0
  px = FIELD.w / 2
  h = 0
  vy = BOUNCE
  face = 1
  squash = 0
  camH = -30
  lavaH = -24
  shake = 0
  flash = 0
  dead = false
  deadT = 0
  plats: Plat[] = [blank(FIELD.w / 2, 0, 360, 'rock')]
  sparks: Spark[] = Array.from({ length: 48 }, () => ({ x: 0, y: 0, vx: 0, vy: 0, life: 0, span: 1, color: '#fff', size: 2 }))
  private vx = 0
  private best = 0
  private topX = FIELD.w / 2
  private topH = 0

  constructor(private env: GameEnv) {
    this.fill()
  }

  step(input: Input) {
    this.t += TICK
    this.fade()
    if (this.dead) return this.dying()
    this.steer(input)
    this.fly()
    this.ledges()
    this.follow()
    this.lava()
  }

  private fill() {
    while (this.topH < this.camH + FIELD.h + 40) {
      const p = nextPlatform(this.topX, this.topH, this.env.random)
      this.plats.push(p)
      this.topX = p.base
      this.topH = p.y
    }
  }

  private emit(x: number, y: number, n: number, colors: string[], speed: number) {
    let left = n
    for (const k of this.sparks) {
      if (left === 0) break
      if (k.life > 0) continue
      const a = this.env.random() * Math.PI * 2
      const v = speed * (0.4 + this.env.random() * 0.6)
      Object.assign(k, { x, y, vx: Math.cos(a) * v, vy: Math.abs(Math.sin(a)) * v, span: 0.4 + this.env.random() * 0.4, size: 2 + Math.floor(this.env.random() * 2), color: colors[left % colors.length] })
      k.life = k.span
      left -= 1
    }
  }

  private fade() {
    this.squash = Math.max(0, this.squash - TICK * 3)
    this.shake = Math.max(0, this.shake - TICK * 14)
    this.flash = Math.max(0, this.flash - TICK * 2)
    this.sparks.forEach((k) => {
      if (k.life <= 0) return
      k.life -= TICK
      k.x += k.vx * TICK
      k.y += k.vy * TICK
      k.vy -= 260 * TICK
    })
    if (this.env.random() < 0.12) this.emit(this.env.random() * FIELD.w, this.lavaH, 1, ['#ff9d3c', '#ffe14d'], 70)
  }

  private steer({ held, pointer }: Input) {
    let dir = (held.has('right') ? 1 : 0) - (held.has('left') ? 1 : 0)
    if (dir === 0 && pointer) dir = clamp(wrapDelta(this.px, pointer.x) / 18, -1, 1)
    this.vx += clamp(dir * SPEED - this.vx, -ACCEL * TICK, ACCEL * TICK)
    this.px = wrapX(this.px + this.vx * TICK)
    if (Math.abs(dir) > 0.3) this.face = Math.sign(dir)
  }

  private fly() {
    const prev = this.h
    this.vy -= GRAVITY * TICK
    this.h += this.vy * TICK
    if (this.vy >= 0) return
    const p = this.plats.find((q) => !q.broken && landed(prev, this.h, wrapDelta(this.px, q.x), q))
    if (p) this.bounce(p)
  }

  private bounce(p: Plat) {
    this.h = p.y
    this.squash = 0.4
    this.emit(this.px, p.y, 4, ['#6f8c97', '#e6f7fb'], 50)
    if (p.kind === 'spring') {
      this.vy = SPRING
      p.press = 0.25
      this.shake = 3
      this.flash = 0.25
      this.env.sfx('whoosh')
      this.emit(this.px, p.y, 8, ['#ffe14d', '#ff9d3c'], 120)
      return
    }
    this.vy = BOUNCE
    this.env.sfx('blip')
    if (p.kind === 'crumble') p.crack = 0.25
  }

  private ledges() {
    this.plats.forEach((p) => {
      if (p.kind === 'moving') p.x = wrapX(p.base + Math.sin(this.t * p.speed + p.phase) * p.amp)
      p.press = Math.max(0, p.press - TICK)
      if (p.crack >= 0 && !p.broken) {
        p.crack -= TICK
        if (p.crack < 0) {
          p.broken = true
          this.env.sfx('blop')
          this.emit(p.x, p.y, 6, ['#9a6238', '#c98d57'], 60)
        }
      }
      if (p.broken) {
        p.fall += 900 * TICK
        p.y -= p.fall * TICK
      }
    })
    const keep = this.plats.filter((p) => p.y > this.camH - 40)
    this.plats.length = 0
    this.plats.push(...keep)
    this.fill()
  }

  private follow() {
    const target = this.h - 110
    if (target > this.camH) this.camH += (target - this.camH) * Math.min(1, 10 * TICK)
    const before = this.score
    this.best = Math.max(this.best, this.h)
    this.score = Math.floor(this.best / 10)
    if (Math.floor(this.score / 50) > Math.floor(before / 50)) this.env.sfx('chime')
  }

  private lava() {
    if (this.t > LAVA_DELAY) this.lavaH += lavaRise(this.best) * TICK
    // Never further than a hair off the bottom of the screen, so a fall is the same as a burn
    this.lavaH = Math.max(this.lavaH, this.camH + 10)
    if (this.h >= this.lavaH) return
    this.dead = true
    this.vy = 170
    this.shake = 6
    this.flash = 0.6
    this.env.sfx('buzz')
    this.emit(this.px, this.lavaH, 16, ['#ff5a52', '#ff9d3c', '#ffe14d'], 150)
  }

  private dying() {
    this.deadT += TICK
    this.vy -= GRAVITY * TICK
    this.h += this.vy * TICK
    this.lavaH = Math.max(this.lavaH, this.camH + 10)
    if (this.deadT >= DEATH_TIME) this.over = 'lost'
  }

  draw(ctx: CanvasRenderingContext2D) {
    drawScene(ctx, this)
  }
}

export const hopper: GameDef = {
  id: 'hopper',
  title: 'Hopper',
  hint: 'left/right · hop up the volcano, outrun the lava',
  icon: drawIcon,
  create: (env) => new Hopper(env),
}

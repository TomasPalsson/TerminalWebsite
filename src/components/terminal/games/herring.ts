import { clamp } from './draw'
import { FIELD, TICK, type Game, type GameDef, type GameEnv, type Input } from './game'
import { MAX_LOAD, PLAY_TIME, POINTS, REACH, SURF, drawIcon, drawScene, type Fish, type Jelly, type Phase, type Pop, type Scene, type Spark } from './herringParts'

const SINK = 56
const REEL = 66
const STEER = 125
const HOOK_R = 3
const JELLY_R = 6.5
const ZAP_TIME = 1
const STUN_TIME = 0.45
const END_TIME = 1.4
const FIRST_DROP = 2.5
const X_MIN = 24
const X_MAX = FIELD.w - 12
const FISH_N = 12
const JELLY_N = 8
const SPARK_N = 48
const POP_N = 6
/** A haul this big counts as a win; below it the game is lost, though the score still counts */
export const WIN_SCORE = 40

export const levelFor = (score: number) => Math.floor(score / 10)
/** How deep the hook may sink: grows with the score */
export const lineFor = (score: number) => Math.min(184, 100 + levelFor(score) * 14)
/** How many fish the line takes on one trip */
export const capFor = (score: number) => Math.min(MAX_LOAD, 3 + levelFor(score))
/** Herring everywhere, cod from the middle down, gold only deep; `frac` is how deep (0 to 1) */
export function kindAt(frac: number, roll: number) {
  const gold = frac > 0.5 ? (frac - 0.5) * 0.3 : 0
  const cod = clamp((frac - 0.15) * 0.9, 0, 0.55)
  return roll < gold ? 2 : roll < gold + cod ? 1 : 0
}
/** Jellyfish in the water: more as the clock runs and the line grows */
export const jellyCount = (elapsed: number, level: number) => Math.min(JELLY_N, 2 + Math.floor(elapsed / 20) + Math.floor(level / 2))
const fishSpeed = (kind: number, level: number) => [50, 34, 64][kind] * (1 + Math.min(level, 8) * 0.04)

export class Herring implements Game, Scene {
  score = 0
  over: Game['over'] = null
  t = 0
  phase: Phase = 'ready'
  x = FIELD.w / 2
  depth = 0
  left = PLAY_TIME
  load = new Uint8Array(MAX_LOAD)
  loaded = 0
  casts = 0
  invul = 0
  shake = 0
  fullT = 0
  endT = 0
  jellyN = 0
  readonly fish: Fish[]
  readonly jellies: Jelly[]
  readonly sparks: Spark[] = Array.from({ length: SPARK_N }, () => ({ x: 0, y: 0, vx: 0, vy: 0, g: 0, life: 0, max: 1, size: 2, color: '#fff' }))
  readonly pops: Pop[] = Array.from({ length: POP_N }, () => ({ x: 0, y: 0, life: 0, text: '', color: '#fff' }))
  private vx = 0
  private readyT = 0
  private stun = 0
  private trail = 0
  private started = false
  private nextSpark = 0
  private nextPop = 0

  constructor(private env: GameEnv) {
    this.fish = Array.from({ length: FISH_N }, () => ({ x: 0, y: 0, base: 0, vx: 0, kind: 0, live: true, wait: 0, phase: 0 }))
    this.jellies = Array.from({ length: JELLY_N }, () => ({ x: 0, y: 0, base: 0, vx: 0, phase: 0 }))
    this.fish.forEach((f) => this.placeFish(f, true))
    while (this.jellyN < jellyCount(0, 0)) this.placeJelly(this.jellies[this.jellyN], this.jellyN++)
  }

  get line() {
    return lineFor(this.score)
  }
  get cap() {
    return capFor(this.score)
  }
  get level() {
    return levelFor(this.score)
  }

  step(input: Input) {
    this.t += TICK
    this.decay()
    this.steer(input)
    this.moveFish()
    this.moveJellies()
    if (this.phase === 'ready') this.stepReady(input)
    else if (this.phase === 'sink') this.stepSink(input)
    else if (this.phase === 'reel') this.stepReel()
    else this.stepEnd()
    if (this.started && this.phase !== 'end') {
      this.left -= TICK
      if (this.left <= 0) this.finish()
    }
  }

  private decay() {
    this.invul = Math.max(0, this.invul - TICK)
    this.shake = Math.max(0, this.shake - TICK)
    this.fullT = Math.max(0, this.fullT - TICK)
    this.sparks.forEach((p) => {
      if (p.life <= 0) return
      p.life -= TICK
      p.vy += p.g * TICK
      p.x += p.vx * TICK
      p.y += p.vy * TICK
    })
    this.pops.forEach((p) => {
      p.life -= TICK
      p.y -= 22 * TICK
    })
  }

  private steer({ held, pointer }: Input) {
    if (this.phase === 'end') return
    const dir = (held.has('right') ? 1 : 0) - (held.has('left') ? 1 : 0)
    // The mouse pulls the boat toward it, never faster than the keys would
    const goal = dir === 0 && pointer ? clamp((pointer.x - this.x) * 6, -STEER, STEER) : dir * STEER
    this.vx += (goal - this.vx) * Math.min(1, TICK * 14)
    this.x = clamp(this.x + this.vx * TICK, X_MIN, X_MAX)
  }

  private stepReady({ pressed }: Input) {
    this.readyT += TICK
    // Only the first drop comes by itself: a player who does nothing then stalls, and the clock ends it
    if (pressed.has('a') || pressed.has('down') || (this.casts === 0 && this.readyT >= FIRST_DROP)) this.drop()
  }

  private drop() {
    this.phase = 'sink'
    this.depth = 0
    this.started = true
    this.casts += 1
    this.env.sfx('whoosh')
    this.burst(this.x, SURF, 6, ['#a8ecf6', '#ffffff'], 60, 160)
  }

  private stepSink({ pressed }: Input) {
    this.depth += SINK * TICK
    this.bubbles()
    if (this.depth >= this.line || ((pressed.has('a') || pressed.has('up')) && this.depth > 10)) {
      this.depth = Math.min(this.depth, this.line)
      this.phase = 'reel'
      this.env.sfx('click')
      return
    }
    this.checkJellies()
  }

  private stepReel() {
    this.bubbles()
    this.checkJellies()
    if (this.stun > 0) {
      this.stun -= TICK
      return
    }
    this.catchFish()
    this.depth -= Math.max(40, REEL - this.loaded * 3) * TICK
    if (this.depth <= 0) this.arrive()
  }

  private stepEnd() {
    this.endT += TICK
    this.depth = Math.max(0, this.depth - 120 * TICK)
    if (this.endT >= END_TIME) this.over = this.score >= WIN_SCORE ? 'won' : 'lost'
  }

  /** The hook is back at the boat: the catch becomes score */
  private arrive() {
    this.depth = 0
    this.readyT = 0
    this.phase = 'ready'
    const level = this.level
    const gained = this.cashIn()
    if (gained > 0) this.env.sfx(gained >= 10 ? 'chime' : 'blip')
    if (this.level > level) {
      this.env.sfx('chime')
      this.addPop('LONGER LINE!', this.x, SURF - 20, '#4aa8ff')
    }
  }

  private cashIn() {
    let gained = 0
    for (let i = 0; i < this.loaded; i++) gained += POINTS[this.load[i]]
    this.loaded = 0
    this.score += gained
    if (gained > 0) {
      this.addPop(`+${gained}`, this.x, SURF - 12, '#ffe14d')
      this.burst(this.x, SURF - 4, 8, ['#ffe14d', '#ffffff'], 70, 120)
    }
    return gained
  }

  private finish() {
    this.cashIn()
    this.phase = 'end'
    this.endT = 0
    this.env.sfx('chime')
  }

  private catchFish() {
    const hy = SURF + this.depth
    for (const f of this.fish) {
      if (!f.live || Math.abs(f.x - this.x) > REACH[f.kind] + HOOK_R || Math.abs(f.y - hy) > 7) continue
      if (this.loaded >= this.cap) {
        if (this.fullT <= 0) this.full()
        continue
      }
      this.load[this.loaded++] = f.kind
      f.live = false
      f.wait = 0.8 + this.env.random() * 1.2
      this.addPop(`+${POINTS[f.kind]}`, f.x, f.y - 8, f.kind === 2 ? '#ffe14d' : '#ffffff')
      this.burst(f.x, f.y, 6, f.kind === 2 ? ['#ffe14d', '#ff9d3c'] : ['#a8ecf6', '#ffffff'], 60, 40)
      this.env.sfx(f.kind === 2 ? 'chime' : f.kind === 1 ? 'clink' : 'beep')
    }
  }

  private full() {
    this.fullT = 0.8
    this.addPop('FULL', this.x, SURF + this.depth - 14, '#ff5a52')
    this.env.sfx('blop')
  }

  private checkJellies() {
    if (this.invul > 0) return
    const hy = SURF + this.depth
    for (let i = 0; i < this.jellyN; i++) {
      const j = this.jellies[i]
      const [dx, dy] = [j.x - this.x, j.y + 2 - hy]
      if (dx * dx + dy * dy < (JELLY_R + HOOK_R) ** 2) return this.zap(j)
    }
  }

  /** A sting: the fish on the line fall off, the hook freezes for a moment, and a hook still sinking is pulled up */
  private zap(j: Jelly) {
    this.invul = ZAP_TIME
    this.shake = 0.4
    this.stun = STUN_TIME
    this.env.sfx('buzz')
    this.burst(this.x, SURF + this.depth, 10, ['#b47cff', '#ffffff', '#ff77c0'], 90, 0)
    if (this.phase === 'sink') this.phase = 'reel'
    else if (this.loaded > 0) {
      this.loaded = 0
      this.addPop('LOST!', this.x, SURF + this.depth - 14, '#ff5a52')
    }
    j.vx = -j.vx
  }

  private moveFish() {
    for (const f of this.fish) {
      if (!f.live) {
        f.wait -= TICK
        if (f.wait <= 0) this.placeFish(f, false)
        continue
      }
      f.x += f.vx * TICK
      f.phase += TICK * 3
      f.y = f.base + Math.sin(f.phase) * 2.5
      if (f.x > FIELD.w + 16 || f.x < -16) this.placeFish(f, false)
    }
  }

  private placeFish(f: Fish, scatter: boolean) {
    const r = this.env.random
    const dir = r() < 0.5 ? -1 : 1
    const frac = r()
    f.kind = kindAt(frac, r())
    f.base = SURF + 18 + frac * (this.line - 26)
    f.x = scatter ? r() * FIELD.w : dir > 0 ? -14 : FIELD.w + 14
    f.vx = dir * fishSpeed(f.kind, this.level) * (0.85 + r() * 0.3)
    f.phase = r() * 6
    f.y = f.base
    f.live = true
  }

  private moveJellies() {
    const want = jellyCount(PLAY_TIME - this.left, this.level)
    while (this.jellyN < want) this.placeJelly(this.jellies[this.jellyN], -1 - this.jellyN++)
    for (let i = 0; i < this.jellyN; i++) {
      const j = this.jellies[i]
      j.x += j.vx * TICK
      j.phase += TICK * 2
      j.y = j.base + Math.sin(j.phase) * 7
      if (j.x > FIELD.w + 20 || j.x < -20) this.placeJelly(j, -1)
    }
  }

  /** `slot` >= 0: the opening jellies sit far from the first drop; otherwise one drifts in from an edge */
  private placeJelly(j: Jelly, slot: number) {
    const r = this.env.random
    const side = slot >= 0 ? slot % 2 : r() < 0.5 ? 0 : 1
    const speed = (10 + r() * 16) * (side ? -1 : 1)
    j.vx = speed
    j.x = slot >= 0 ? (side ? 250 + r() * 50 : 20 + r() * 50) : side ? FIELD.w + 18 : -18
    j.base = SURF + 36 + r() * (this.line - 44)
    j.phase = r() * 6
    j.y = j.base
  }

  private bubbles() {
    this.trail -= TICK
    if (this.trail > 0) return
    this.trail = 0.1
    const p = this.sparks[this.nextSpark]
    this.nextSpark = (this.nextSpark + 1) % SPARK_N
    Object.assign(p, { x: this.x + (this.env.random() - 0.5) * 4, y: SURF + this.depth, vx: 0, vy: -10, g: -30, life: 0.7, max: 0.7, size: 1.5, color: '#bff3ff' })
  }

  private burst(x: number, y: number, n: number, colors: readonly string[], speed: number, g: number) {
    for (let i = 0; i < n; i++) {
      const p = this.sparks[this.nextSpark]
      this.nextSpark = (this.nextSpark + 1) % SPARK_N
      const a = this.env.random() * Math.PI * 2
      const v = speed * (0.4 + this.env.random() * 0.6)
      const life = 0.35 + this.env.random() * 0.35
      Object.assign(p, { x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, g, life, max: life, size: 1.5 + this.env.random() * 1.5, color: colors[i % colors.length] })
    }
  }

  private addPop(text: string, x: number, y: number, color: string) {
    Object.assign(this.pops[this.nextPop], { x, y, life: 1, text, color })
    this.nextPop = (this.nextPop + 1) % POP_N
  }

  draw(ctx: CanvasRenderingContext2D) {
    drawScene(ctx, this)
  }
}

export const herring: GameDef = {
  id: 'herring',
  title: 'Herring',
  hint: 'arrows steer · a reels in · dodge jellyfish',
  icon: drawIcon,
  create: (env) => new Herring(env),
}

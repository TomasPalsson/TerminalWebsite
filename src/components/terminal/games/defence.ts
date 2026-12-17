import { INK, clamp, clear, disc, rect } from './draw'
import {
  BASE, BLAST_TIME, GROUND_Y, TOP_Y, TOWN_X, blastRadius, chainPoints, drawBanner, drawBlast, drawCrosshair, drawPop, drawShot, drawSpark,
  drawStrip, drawWarhead, drawWorld, free, pool, wavePlan, type Blast, type Pop, type Shot, type Spark, type Warhead,
} from './defenceParts'
import { FIELD, TICK, type Game, type GameDef, type GameEnv, type Input } from './game'

const SHOT_SPEED = 240
const BLAST_SIZE = 24
const CHAIN_SIZE = 17
const COOLDOWN = 0.14
const DEATH_TIME = 1.8

type Town = { alive: boolean; flash: number }

const warhead = (): Warhead => ({ alive: false, x0: 0, y0: 0, x1: 0, y1: 0, x: 0, y: 0, t: 0, dur: 1, town: 0, splitAt: 2 })
const shot = (): Shot => ({ alive: false, x0: 0, y0: 0, x1: 0, y1: 0, x: 0, y: 0, t: 0, dur: 1 })
const blast = (): Blast => ({ alive: false, x: 0, y: 0, age: 0, max: 0, chain: 0 })
const spark = (): Spark => ({ alive: false, x: 0, y: 0, vx: 0, vy: 0, life: 0, color: INK.white })
const pop = (): Pop => ({ alive: false, x: 0, y: 0, age: 0, value: 0 })

export class Defence implements Game {
  score = 0
  over: Game['over'] = null
  wave = 0
  ammo = 0
  readonly towns: Town[] = TOWN_X.map(() => ({ alive: true, flash: 0 }))
  readonly warheads = pool(40, warhead)
  readonly shots = pool(12, shot)
  readonly blasts = pool(48, blast)
  private sparks = pool(160, spark)
  private pops = pool(10, pop)
  cross = { x: FIELD.w / 2, y: 110 }
  private reach = 0
  private cooldown = 0
  private kick = 0
  private baseFlash = 0
  private shake = 0
  private shakeX = 0
  private shakeY = 0
  private flash = 0
  /** Seconds before the next warhead appears; also the quiet between waves */
  private pause = 0
  private toSpawn = 0
  private banner = ''
  private bannerAge = 0
  private bannerLeft = 0
  private nextBanner = ''
  private dying = 0
  /** Warheads shot down this wave; a wave survived by luck alone pays no ammo bonus */
  private kills = 0

  constructor(private env: GameEnv) {
    this.startWave(1, 2.2)
  }

  step(input: Input) {
    this.tickEffects()
    if (this.dying > 0) {
      this.dying -= TICK
      this.runBlasts()
      if (this.dying <= 0) this.over = 'lost'
      return
    }
    this.aim(input)
    this.cooldown -= TICK
    if (input.pressed.has('a')) this.fire()
    this.runSpawner()
    this.runShots()
    this.runWarheads()
    this.runBlasts()
    this.checkWave()
  }

  private startWave(n: number, delay: number) {
    this.wave = n
    const plan = wavePlan(n)
    this.ammo = plan.ammo
    this.kills = 0
    this.toSpawn = plan.count
    this.pause = delay
    this.showBanner(`WAVE ${n}`)
  }

  private showBanner(message: string) {
    this.banner = message
    this.bannerAge = 0
    this.bannerLeft = 1.4
  }

  private aim({ held, pointer }: Input) {
    if (pointer) {
      this.cross.x = clamp(pointer.x, 6, FIELD.w - 6)
      this.cross.y = clamp(pointer.y, TOP_Y + 4, GROUND_Y - 14)
      return
    }
    const dx = Number(held.has('right')) - Number(held.has('left'))
    const dy = Number(held.has('down')) - Number(held.has('up'))
    this.reach = dx || dy ? this.reach + TICK : 0
    if (!dx && !dy) return
    // Starts slow enough to place a shot exactly, and runs away to cross the screen in a second
    const speed = 90 + 260 * Math.min(1, this.reach / 0.7)
    const norm = dx && dy ? Math.SQRT1_2 : 1
    this.cross.x = clamp(this.cross.x + dx * speed * norm * TICK, 6, FIELD.w - 6)
    this.cross.y = clamp(this.cross.y + dy * speed * norm * TICK, TOP_Y + 4, GROUND_Y - 14)
  }

  private fire() {
    const s = free(this.shots)
    if (this.cooldown > 0) return
    if (!s || this.ammo <= 0) {
      this.env.sfx('buzz')
      return
    }
    this.cooldown = COOLDOWN
    this.ammo -= 1
    const target = { x: this.cross.x, y: Math.min(this.cross.y, BASE.y - 12) }
    Object.assign(s, { alive: true, x0: BASE.x, y0: BASE.y, x1: target.x, y1: target.y, x: BASE.x, y: BASE.y, t: 0 })
    s.dur = Math.hypot(target.x - BASE.x, target.y - BASE.y) / SHOT_SPEED
    this.kick = 1
    this.baseFlash = 0.08
    this.env.sfx('click')
  }

  private runSpawner() {
    this.pause -= TICK
    if (this.pause > 0 || this.toSpawn <= 0) return
    const plan = wavePlan(this.wave)
    // From wave 3 some come as pairs, so one blast cannot always cover everything
    const volley = this.wave >= 3 && this.env.random() < 0.3 ? 2 : 1
    for (let i = 0; i < volley && this.toSpawn > 0; i++) {
      this.launchWarhead(TOP_Y + 2 + this.env.random() * 2, 8 + this.env.random() * (FIELD.w - 16), this.pickTown())
      this.toSpawn -= 1
    }
    this.pause = plan.gap * (0.7 + this.env.random() * 0.6) * volley
  }

  private pickTown() {
    const alive = this.towns.flatMap((t, i) => (t.alive ? [i] : []))
    return alive.length ? alive[Math.floor(this.env.random() * alive.length)] : 0
  }

  /** A warhead from (x0, y0) to a town; `speed` is units per second */
  launchWarhead(y0: number, x0: number, town: number, speed = wavePlan(this.wave).speed, splitAt?: number) {
    const w = free(this.warheads)
    if (!w) return
    const [x1, y1] = [TOWN_X[town], GROUND_Y - 6]
    Object.assign(w, { alive: true, x0, y0, x1, y1, x: x0, y: y0, t: 0, town })
    w.dur = Math.hypot(x1 - x0, y1 - y0) / speed
    w.splitAt = splitAt ?? (this.env.random() < wavePlan(this.wave).split ? w.dur * (0.25 + this.env.random() * 0.2) : 2 * w.dur)
  }

  private runShots() {
    for (const s of this.shots) {
      if (!s.alive) continue
      s.t += TICK
      const k = Math.min(1, s.t / s.dur)
      s.x = s.x0 + (s.x1 - s.x0) * k
      s.y = s.y0 + (s.y1 - s.y0) * k
      if (k < 1) continue
      s.alive = false
      this.explode(s.x1, s.y1, BLAST_SIZE, 0)
    }
  }

  private explode(x: number, y: number, max: number, chain: number) {
    const b = free(this.blasts)
    if (b) Object.assign(b, { alive: true, x, y, age: 0, max, chain })
    this.env.sfx('thud')
    this.burst(x, y, 10, chain > 0 ? INK.pink : INK.orange, 70)
  }

  private runWarheads() {
    for (const w of this.warheads) {
      if (!w.alive) continue
      w.t += TICK
      const k = Math.min(1, w.t / w.dur)
      w.x = w.x0 + (w.x1 - w.x0) * k
      w.y = w.y0 + (w.y1 - w.y0) * k
      if (w.t >= w.splitAt) this.split(w)
      else if (k >= 1) this.land(w)
    }
  }

  /** Splits into two heads that carry on towards other towns from where it is */
  private split(w: Warhead) {
    w.alive = false
    this.burst(w.x, w.y, 6, INK.white, 50)
    const remaining = Math.hypot(w.x1 - w.x, w.y1 - w.y)
    for (let i = 0; i < 2; i++) this.launchWarhead(w.y, w.x, this.pickTown(), Math.max(14, remaining / Math.max(0.5, w.dur - w.t)), 2 * w.dur)
  }

  private land(w: Warhead) {
    w.alive = false
    const town = this.towns[w.town]
    this.burst(w.x, w.y, 18, INK.orange, 110)
    this.env.sfx('knock')
    this.shake = Math.max(this.shake, 0.35)
    if (!town.alive) return
    town.alive = false
    town.flash = 0.2
    this.flash = 0.25
    this.burst(w.x, w.y - 6, 14, INK.blue, 90)
    if (this.towns.every((t) => !t.alive)) this.fall()
  }

  /** Last town gone: everything still in the air goes off, then the console may call it */
  private fall() {
    this.dying = DEATH_TIME
    this.env.sfx('alarm')
    this.shake = 0.8
    for (const w of this.warheads) {
      if (!w.alive) continue
      w.alive = false
      this.explode(w.x, w.y, CHAIN_SIZE, 1)
    }
  }

  private runBlasts() {
    for (const b of this.blasts) {
      if (!b.alive) continue
      b.age += TICK
      if (b.age >= BLAST_TIME) b.alive = false
      else if (this.dying <= 0) this.reap(b)
    }
  }

  /** Warheads inside the blast die and set off a smaller one of their own: that is the chain */
  private reap(b: Blast) {
    const r = blastRadius(b.age, b.max) + 2
    for (const w of this.warheads) {
      if (!w.alive || Math.hypot(w.x - b.x, w.y - b.y) > r) continue
      w.alive = false
      const level = b.chain + 1
      const value = chainPoints(level)
      this.score += value
      this.kills += 1
      this.popup(w.x, w.y, value)
      this.explode(w.x, w.y, CHAIN_SIZE, level)
      if (level > 1) this.env.sfx('beep')
    }
  }

  private checkWave() {
    if (this.toSpawn > 0 || this.warheads.some((w) => w.alive) || this.pause > 0) return
    const alive = this.towns.filter((t) => t.alive).length
    const bonus = this.kills > 0 ? this.ammo * 5 + alive * 20 : 0
    this.score += bonus
    this.env.sfx('chime')
    const next = this.wave + 1
    // A broken town is rebuilt every other wave, so one bad wave is not the end
    const broken = this.towns.find((t) => !t.alive)
    if (broken && this.wave % 2 === 0) broken.alive = true
    this.startWave(next, 2.4)
    this.showBanner(bonus ? `CLEAR +${bonus}` : 'SURVIVED')
    this.nextBanner = `WAVE ${next}`
  }

  private burst(x: number, y: number, n: number, color: string, speed: number) {
    for (let i = 0; i < n; i++) {
      const s = free(this.sparks)
      if (!s) return
      const a = this.env.random() * Math.PI * 2
      const v = speed * (0.3 + this.env.random() * 0.7)
      Object.assign(s, { alive: true, x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 20, life: 0.4 + this.env.random() * 0.5, color })
    }
  }

  private popup(x: number, y: number, value: number) {
    const p = free(this.pops)
    if (p) Object.assign(p, { alive: true, x, y, age: 0, value })
  }

  private tickEffects() {
    this.kick = Math.max(0, this.kick - TICK * 6)
    this.flash = Math.max(0, this.flash - TICK)
    this.baseFlash = Math.max(0, this.baseFlash - TICK)
    this.shake = Math.max(0, this.shake - TICK)
    this.towns.forEach((t) => (t.flash = Math.max(0, t.flash - TICK)))
    const amp = Math.min(this.shake, 0.4) * 10
    this.shakeX = amp ? (this.env.random() - 0.5) * amp : 0
    this.shakeY = amp ? (this.env.random() - 0.5) * amp : 0
    for (const s of this.sparks) {
      if (!s.alive) continue
      s.life -= TICK
      s.vy += 160 * TICK
      s.x += s.vx * TICK
      s.y += s.vy * TICK
      if (s.life <= 0 || s.y > GROUND_Y) s.alive = false
    }
    for (const p of this.pops) {
      p.age += TICK
      if (p.age > 1.4) p.alive = false
    }
    this.bannerAge += TICK
    this.bannerLeft -= TICK
    // The clear message gives way to the next wave's name
    if (this.bannerLeft <= 0 && this.nextBanner) {
      this.showBanner(this.nextBanner)
      this.nextBanner = ''
    }
  }

  draw(ctx: CanvasRenderingContext2D) {
    clear(ctx, INK.black)
    ctx.save()
    ctx.translate(this.shakeX, this.shakeY)
    rect(ctx, 0, TOP_Y, FIELD.w, GROUND_Y - TOP_Y, '#0a1620')
    drawWorld(ctx, this.towns, this.ammo, this.baseFlash)
    this.shots.forEach((s) => s.alive && drawShot(ctx, s))
    this.warheads.forEach((w) => w.alive && drawWarhead(ctx, w))
    this.blasts.forEach((b) => b.alive && drawBlast(ctx, b))
    this.sparks.forEach((s) => s.alive && drawSpark(ctx, s))
    this.pops.forEach((p) => p.alive && drawPop(ctx, p))
    if (this.dying <= 0) drawCrosshair(ctx, this.cross.x, this.cross.y, this.kick)
    ctx.restore()
    if (this.flash > 0) {
      ctx.globalAlpha = this.flash * 1.4
      rect(ctx, 0, TOP_Y, FIELD.w, GROUND_Y - TOP_Y, INK.white)
      ctx.globalAlpha = 1
    }
    drawStrip(ctx, this.score, this.wave, this.towns.filter((t) => t.alive).length)
    if (this.bannerLeft > 0 && this.dying <= 0) drawBanner(ctx, this.banner, this.bannerAge)
  }
}

export const defence: GameDef = {
  id: 'defence',
  title: 'Defence',
  hint: 'arrows or mouse aim · a fires · chain the blasts',
  icon: (ctx) => {
    rect(ctx, 0, 30, 48, 6, '#1c2f26')
    rect(ctx, 5, 25, 6, 5, INK.blue)
    rect(ctx, 37, 22, 6, 8, INK.blue)
    ;[[8, 2, 20], [30, 0, 10]].forEach(([x, y, tx]) => {
      ctx.strokeStyle = INK.red
      ctx.lineWidth = 1.5
      ctx.beginPath()
      ctx.moveTo(x, y)
      ctx.lineTo(tx, y + 18)
      ctx.stroke()
    })
    disc(ctx, 24, 15, 9, INK.orange)
    disc(ctx, 24, 15, 6, INK.yellow)
    disc(ctx, 24, 15, 3, INK.white)
  },
  create: (env) => new Defence(env),
}

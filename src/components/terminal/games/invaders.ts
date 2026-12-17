import { INK, clamp, clear, rect, text } from './draw'
import { FIELD, TICK, type Game, type GameDef, type GameEnv, type Input } from './game'
import {
  ALIEN_COLORS, ALIEN_H, ALIEN_W, CELL_H, CELL_W, COLS, HUD_H, ROW_TYPE, SAUCER_W, SAUCER_Y, SHIELD_TOP, SHIP_Y, TYPE_POINTS,
  Shields, Sparks, drawAlien, drawBomb, drawHud, drawSaucer, drawShip,
} from './invadersParts'

const MAX_ROWS = 5
const SHIP_SPEED = 130
const BULLET_SPEED = 300 * TICK
const FIRE_COOL = 0.25
const DEATH_TIME = 1.1
const SAUCER_POINTS = [50, 100, 100, 150, 150, 300]
const FORMATION_W = (COLS - 1) * CELL_W + ALIEN_W

/** Seconds between marching steps: the fewer aliens are left, and the later the wave, the faster */
export const stepTime = (alive: number, total: number, wave: number) => Math.max(0.025, (0.03 + (0.5 * alive) / total) / (1 + 0.15 * (wave - 1)))

type Shot = { x: number; y: number }
type Pop = { text: string; x: number; y: number; life: number }

export class Invaders implements Game {
  score = 0
  over: Game['over'] = null
  lives = 3
  wave = 0
  shipX = FIELD.w / 2
  rows = 4
  ox = 0
  oy = 0
  alive = new Uint8Array(MAX_ROWS * COLS)
  count = 0
  bullets: Shot[] = []
  bombs: Shot[] = []
  private total = 0
  private dir = 1
  private frame = 0
  private march = 0
  private t = 0
  /** Seconds of grace at the start of a wave: no bombs, no marching */
  private intro = 0
  /** Counts down after the last alien dies, then the next wave starts */
  private next = 0
  private dying = 0
  private invuln = 0
  private cool = 0
  private bombWait = 0
  private saucerWait = 0
  private saucer: { x: number; dir: number } | null = null
  private flash = 0
  private kick = 0
  private shake = 0
  private fired = false
  private pops: Pop[] = []
  private shields = new Shields()
  private sparks = new Sparks()
  private stars: { x: number; y: number }[]

  constructor(private env: GameEnv) {
    this.stars = Array.from({ length: 32 }, () => ({ x: env.random() * FIELD.w, y: HUD_H + env.random() * (FIELD.h - HUD_H) }))
    this.startWave(1)
  }

  private startWave(n: number) {
    this.wave = n
    this.rows = n >= 3 ? 5 : 4
    this.alive.fill(0)
    this.alive.fill(1, 0, this.rows * COLS)
    this.count = this.total = this.rows * COLS
    this.ox = (FIELD.w - FORMATION_W) / 2
    this.oy = 30 + Math.min(n - 1, 4) * 8
    this.dir = 1
    this.march = 0
    this.frame = 0
    this.intro = 1.5
    this.next = 0
    this.bombWait = 1.5
    this.saucerWait = 8 + this.env.random() * 5
    this.saucer = null
    this.bullets.length = 0
    this.bombs.length = 0
    this.shields.reset()
  }

  step(input: Input) {
    this.t += TICK
    this.sparks.update()
    this.flash = Math.max(0, this.flash - TICK)
    this.kick = Math.max(0, this.kick - TICK * 8)
    this.shake = Math.max(0, this.shake - TICK)
    this.invuln = Math.max(0, this.invuln - TICK)
    this.cool -= TICK
    this.pops = this.pops.filter((p) => (p.life -= TICK) > 0)
    if (this.dying > 0) {
      this.dying -= TICK
      if (this.dying <= 0) this.afterDeath()
      return
    }
    this.steer(input)
    this.shoot(input)
    this.flyBullets()
    if (this.next > 0) {
      this.next -= TICK
      if (this.next <= 0) this.startWave(this.wave + 1)
      return
    }
    if (this.intro > 0) {
      this.intro -= TICK
      return
    }
    this.marchAliens()
    this.dropBombs()
    this.flyBombs()
    this.flySaucer()
  }

  private steer({ held, pointer }: Input) {
    let move = (held.has('right') ? 1 : 0) - (held.has('left') ? 1 : 0)
    if (pointer) {
      const gap = clamp(pointer.x, 10, FIELD.w - 10) - this.shipX
      move = clamp(gap / 3, -2, 2)
    }
    this.shipX = clamp(this.shipX + move * SHIP_SPEED * TICK, 10, FIELD.w - 10)
  }

  private shoot({ held, pressed, pointer }: Input) {
    const want = pressed.has('a') || held.has('a') || !!pointer?.down
    if (!want || this.cool > 0 || this.bullets.length >= 2) return
    this.bullets.push({ x: this.shipX, y: SHIP_Y - 2 })
    this.cool = FIRE_COOL
    this.flash = 0.07
    this.kick = 1
    this.fired = true
    this.env.sfx('blop')
  }

  private flyBullets() {
    for (let i = this.bullets.length - 1; i >= 0; i--) {
      const b = this.bullets[i]
      const from = b.y
      b.y -= BULLET_SPEED
      if (b.y < HUD_H || this.bulletHits(b, from)) this.bullets.splice(i, 1)
    }
  }

  /** True when the shot is spent: it struck a bunker, a bomb, the saucer or an alien */
  private bulletHits(b: Shot, from: number) {
    const crash = this.shields.crash(b.x, from, b.y)
    if (crash >= 0) {
      this.shields.erode(b.x, crash, this.env.random)
      this.sparks.burst(b.x, crash, INK.green, 4, 50, this.env.random)
      return true
    }
    const bomb = this.bombs.findIndex((o) => Math.abs(o.x - b.x) < 4 && Math.abs(o.y + 3 - b.y) < 6)
    if (bomb >= 0) {
      this.sparks.burst(b.x, b.y, INK.orange, 6, 70, this.env.random)
      this.bombs.splice(bomb, 1)
      return true
    }
    const s = this.saucer
    if (s && b.x >= s.x && b.x <= s.x + SAUCER_W && b.y <= SAUCER_Y + 10 && b.y >= SAUCER_Y) {
      this.hitSaucer(s.x)
      return true
    }
    return this.hitAlien(b)
  }

  private hitAlien(b: Shot) {
    const dx = b.x - this.ox
    const dy = b.y - this.oy
    const col = Math.floor(dx / CELL_W)
    const row = Math.floor(dy / CELL_H)
    if (col < 0 || col >= COLS || row < 0 || row >= this.rows) return false
    if (dx - col * CELL_W >= ALIEN_W || dy - row * CELL_H >= ALIEN_H || !this.alive[row * COLS + col]) return false
    this.alive[row * COLS + col] = 0
    this.count -= 1
    const type = ROW_TYPE[row]
    this.score += TYPE_POINTS[type]
    this.sparks.burst(this.ox + col * CELL_W + ALIEN_W / 2, this.oy + row * CELL_H + ALIEN_H / 2, ALIEN_COLORS[type], 10, 90, this.env.random)
    this.env.sfx('blip')
    if (this.count === 0) {
      this.next = 1.1
      this.bombs.length = 0
      this.saucer = null
      this.env.sfx('chime')
    }
    return true
  }

  private hitSaucer(x: number) {
    const points = SAUCER_POINTS[Math.floor(this.env.random() * SAUCER_POINTS.length)]
    this.score += points
    this.saucer = null
    this.pops.push({ text: String(points), x: x + SAUCER_W / 2, y: SAUCER_Y + 5, life: 1 })
    this.sparks.burst(x + SAUCER_W / 2, SAUCER_Y + 5, INK.red, 16, 110, this.env.random)
    this.sparks.burst(x + SAUCER_W / 2, SAUCER_Y + 5, INK.yellow, 8, 80, this.env.random)
    this.env.sfx('chime')
  }

  private marchAliens() {
    this.march += TICK
    if (this.march < stepTime(this.count, this.total, this.wave)) return
    this.march = 0
    this.frame ^= 1
    let [min, max, low] = [COLS, -1, 0]
    for (let i = 0; i < this.rows * COLS; i++) {
      if (!this.alive[i]) continue
      min = Math.min(min, i % COLS)
      max = Math.max(max, i % COLS)
      low = Math.max(low, Math.floor(i / COLS))
    }
    // The last few scuttle faster
    const dx = this.dir * (this.count <= 3 ? 6 : 4)
    if (this.ox + min * CELL_W + dx < 6 || this.ox + max * CELL_W + ALIEN_W + dx > FIELD.w - 6) {
      this.oy += 8
      this.dir = -this.dir
    } else this.ox += dx
    const bottom = this.oy + low * CELL_H + ALIEN_H
    if (bottom >= SHIELD_TOP) this.trample()
    if (bottom >= SHIP_Y - 2) this.hitShip(this.lives)
  }

  /** Aliens that walk into the bunkers eat them */
  private trample() {
    for (let i = 0; i < this.rows * COLS; i++) {
      if (this.alive[i]) this.shields.clear(this.ox + (i % COLS) * CELL_W, this.oy + Math.floor(i / COLS) * CELL_H, ALIEN_W, ALIEN_H)
    }
  }

  /** The lowest live row of a column, or -1 */
  private lowest(col: number) {
    for (let row = this.rows - 1; row >= 0; row--) if (this.alive[row * COLS + col]) return row
    return -1
  }

  private dropBombs() {
    this.bombWait -= TICK
    if (this.bombWait > 0 || this.bombs.length >= Math.min(5, 2 + this.wave)) return
    const rush = (1.2 - 0.09 * (this.wave - 1)) * (0.5 + (0.5 * this.count) / this.total)
    this.bombWait = Math.max(0.3, rush) * (0.7 + 0.6 * this.env.random())
    // Often from above the player, so standing still is never safe
    const aimed = Math.round((this.shipX - this.ox - ALIEN_W / 2) / CELL_W)
    const start = this.env.random() < 0.3 ? clamp(aimed, 0, COLS - 1) : Math.floor(this.env.random() * COLS)
    for (let d = 0; d < COLS; d++) {
      const col = (start + d) % COLS
      const row = this.lowest(col)
      if (row < 0) continue
      this.bombs.push({ x: this.ox + col * CELL_W + ALIEN_W / 2, y: this.oy + row * CELL_H + ALIEN_H })
      return
    }
  }

  private flyBombs() {
    const speed = Math.min(110, 70 + 6 * this.wave) * TICK
    for (let i = this.bombs.length - 1; i >= 0; i--) {
      const b = this.bombs[i]
      b.y += speed
      const crash = this.shields.crash(b.x, b.y + 6 - speed, b.y + 6)
      if (crash >= 0) {
        this.shields.erode(b.x, crash, this.env.random)
        this.sparks.burst(b.x, crash, INK.green, 5, 50, this.env.random)
        this.bombs.splice(i, 1)
      } else if (this.invuln <= 0 && Math.abs(b.x - this.shipX) < 8 && b.y + 6 >= SHIP_Y + 2 && b.y <= SHIP_Y + 12) {
        this.hitShip(1)
        return
      } else if (b.y > FIELD.h) this.bombs.splice(i, 1)
    }
  }

  private flySaucer() {
    const s = this.saucer
    if (s) {
      s.x += s.dir * 55 * TICK
      if (s.x < -SAUCER_W - 2 || s.x > FIELD.w + 2) this.saucer = null
      return
    }
    this.saucerWait -= TICK
    if (this.saucerWait > 0 || this.count < 8) return
    const dir = this.env.random() < 0.5 ? 1 : -1
    this.saucer = { x: dir > 0 ? -SAUCER_W : FIELD.w, dir }
    this.saucerWait = 14 + this.env.random() * 8
    this.env.sfx('whistle')
  }

  private hitShip(lives: number) {
    this.lives -= lives
    this.dying = DEATH_TIME
    this.shake = 0.5
    this.bullets.length = 0
    this.bombs.length = 0
    const r = this.env.random
    this.sparks.burst(this.shipX, SHIP_Y + 6, INK.white, 24, 130, r)
    this.sparks.burst(this.shipX, SHIP_Y + 6, INK.green, 16, 100, r)
    this.sparks.burst(this.shipX, SHIP_Y + 6, INK.orange, 16, 160, r)
    this.env.sfx('buzz')
  }

  private afterDeath() {
    if (this.lives <= 0) {
      this.over = 'lost'
      return
    }
    this.invuln = 2
    this.bombWait = 1.2
  }

  draw(ctx: CanvasRenderingContext2D) {
    clear(ctx, INK.black)
    ctx.save()
    if (this.shake > 0) ctx.translate(Math.sin(this.t * 90) * this.shake * 6, Math.cos(this.t * 70) * this.shake * 6)
    this.stars.forEach((s, i) => rect(ctx, s.x, HUD_H + ((s.y - HUD_H + this.t * 3) % (FIELD.h - HUD_H)), 1, 1, i % 3 ? INK.slate : INK.grey))
    this.shields.draw(ctx)
    this.drawAliens(ctx)
    if (this.saucer) drawSaucer(ctx, this.saucer.x, SAUCER_Y)
    this.bombs.forEach((b) => drawBomb(ctx, b.x, b.y))
    this.bullets.forEach((b) => rect(ctx, b.x - 1, b.y, 2, 6, INK.yellow))
    this.drawPlayer(ctx)
    this.sparks.draw(ctx)
    this.pops.forEach((p) => text(ctx, p.text, p.x, p.y - (1 - p.life) * 8, INK.yellow, 9))
    ctx.restore()
    this.drawBanner(ctx)
    drawHud(ctx, this.score, this.wave, Math.max(0, this.lives))
  }

  private drawAliens(ctx: CanvasRenderingContext2D) {
    for (let i = 0; i < this.rows * COLS; i++) {
      if (this.alive[i]) drawAlien(ctx, ROW_TYPE[Math.floor(i / COLS)], this.frame, this.ox + (i % COLS) * CELL_W, this.oy + Math.floor(i / COLS) * CELL_H)
    }
  }

  private drawPlayer(ctx: CanvasRenderingContext2D) {
    if (this.dying > 0 || this.over) return
    if (this.invuln > 0 && Math.floor(this.invuln * 12) % 2) return
    drawShip(ctx, this.shipX, SHIP_Y + this.kick * 2)
    if (this.flash > 0) rect(ctx, this.shipX - 2, SHIP_Y - 5, 4, 4, INK.white)
  }

  private drawBanner(ctx: CanvasRenderingContext2D) {
    if (this.intro > 0 && this.wave > 0) text(ctx, `WAVE ${this.wave}`, FIELD.w / 2, 140, INK.green, 14)
    if (this.wave === 1 && !this.fired && this.t < 6) text(ctx, 'ARROWS MOVE   SPACE FIRES', FIELD.w / 2, 162, INK.white, 9)
  }
}

export const invaders: GameDef = {
  id: 'invaders',
  title: 'Invaders',
  hint: 'arrows move · space fires · shields crumble',
  icon: (ctx) => {
    drawAlien(ctx, 0, 0, 2, 1)
    drawAlien(ctx, 2, 0, 26, 1)
    rect(ctx, 23, 17, 2, 5, INK.yellow)
    drawShip(ctx, 24, 24, 2)
  },
  create: (env) => new Invaders(env),
}

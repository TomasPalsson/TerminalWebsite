import { INK, clamp, clear, rect, text } from './draw'
import { FIELD, TICK, type Game, type GameDef, type GameEnv, type Input } from './game'
import {
  MAX_WEAPON, TOP, Sparks, aimed, bossEntering, bossVolley, buildWave, drawBoss, drawEnemy, drawFoes, drawHud, drawIcon, drawPickups, drawPlayer, drawStars,
  fireDelay, isBossWave, keep, makeBoss, makeStars, moveEnemy, offScreen, playerShots, scrollStars, stepBoss,
  type Boss, type Enemy, type Pickup, type Shot,
} from './starfieldParts'

const START = { x: FIELD.w / 2, y: 205 }
const SPEED = 125
const BLAST = [INK.white, INK.orange, INK.yellow, INK.red]

export class StarfieldGame implements Game {
  score = 0
  over: Game['over'] = null
  lives = 3
  weapon = 1
  wave = 0
  px = START.x
  py = START.y
  alive = true
  invuln = 0
  enemies: Enemy[] = []
  shots: Shot[] = []
  foes: Shot[] = []
  pickups: Pickup[] = []
  boss: Boss | null = null
  private time = 0
  private cool = 0
  private recoil = 0
  private bank = 0
  private respawn = 0
  private ending = 0
  /** Breather before the next wave, counted only while the screen is empty */
  private rest = 0.4
  private banner = 0
  private shake = 0
  private flash = 0
  private fired = false
  private shotCount = 0
  private stars: Float32Array
  private fx: Sparks

  constructor(private env: GameEnv) {
    this.stars = makeStars(env.random)
    this.fx = new Sparks(env.random)
  }

  step(input: Input) {
    this.time += TICK
    this.shake = Math.max(0, this.shake - 30 * TICK)
    this.flash = Math.max(0, this.flash - TICK)
    this.banner = Math.max(0, this.banner - TICK)
    this.invuln = Math.max(0, this.invuln - TICK)
    scrollStars(this.stars)
    this.fx.step()
    if (this.alive) {
      this.movePlayer(input)
      this.fire(input)
    } else this.waitToRespawn()
    this.moveShots()
    this.moveEnemies()
    if (this.boss) this.moveBoss()
    this.moveFoes()
    this.movePickups()
    this.nextWave()
    if (this.ending > 0 && (this.ending -= TICK) <= 0) this.over = 'lost'
  }

  private movePlayer({ held, pointer }: Input) {
    let dx = (held.has('right') ? 1 : 0) - (held.has('left') ? 1 : 0)
    let dy = (held.has('down') ? 1 : 0) - (held.has('up') ? 1 : 0)
    let speed = SPEED
    if (pointer && dx === 0 && dy === 0) {
      // The mouse drags the ship, a little above the finger
      const [gx, gy] = [pointer.x - this.px, pointer.y - 24 - this.py]
      const d = Math.hypot(gx, gy)
      if (d > 2) {
        dx = gx / d
        dy = gy / d
        speed = Math.min(170, d * 8)
      }
    }
    const len = Math.hypot(dx, dy) || 1
    const norm = Math.min(1, len)
    this.px = clamp(this.px + ((dx / len) * norm * speed) * TICK, 9, FIELD.w - 9)
    this.py = clamp(this.py + ((dy / len) * norm * speed) * TICK, TOP + 14, FIELD.h - 12)
    this.bank += (dx - this.bank) * 0.25
  }

  private fire({ held, pressed, pointer }: Input) {
    this.cool -= TICK
    this.recoil = Math.max(0, this.recoil - TICK * 7)
    if (!held.has('a') && !pressed.has('a') && !pointer?.down) return
    // React on the press itself, but never faster than mashing allows
    if (pressed.has('a')) this.cool = Math.min(this.cool, 0.04)
    if (this.cool > 0 || this.shots.length > 70) return
    this.cool = fireDelay(this.weapon)
    playerShots(this.weapon, this.px, this.py - 10, this.shots)
    this.recoil = 1
    this.fired = true
    if (this.shotCount++ % 3 === 0) this.env.sfx('blip')
  }

  private waitToRespawn() {
    if (this.ending > 0 || (this.respawn -= TICK) > 0) return
    this.alive = true
    this.px = START.x
    this.py = START.y
    this.invuln = 2.2
    this.cool = 0
  }

  private moveShots() {
    this.shots.forEach((s) => {
      s.x += s.vx * TICK
      s.y += s.vy * TICK
      if (s.y < TOP + 2) s.spent = true
    })
    this.shots.forEach((s) => {
      if (s.spent) return
      const hit = this.enemies.find((e) => e.t >= 0 && Math.abs(e.x - s.x) < 9 && Math.abs(e.y - s.y) < 8)
      if (hit) this.damage(hit, s)
      else if (this.boss && !bossEntering(this.boss) && Math.abs(this.boss.x - s.x) < 27 && Math.abs(this.boss.y - s.y) < 12) this.hitBoss(this.boss, s)
    })
    keep(this.shots, (s) => !s.spent)
  }

  private damage(e: Enemy, s: Shot) {
    s.spent = true
    e.hp -= 1
    e.flash = 0.07
    this.fx.burst(s.x, s.y, 3, [INK.white, INK.yellow], 60, 1.5)
    if (e.hp > 0) return
    this.score += e.worth
    this.fx.burst(e.x, e.y, 14, BLAST, 95)
    this.env.sfx('blop')
    if (e.carrier) this.pickups.push({ x: e.x, y: e.y })
  }

  private hitBoss(b: Boss, s: Shot) {
    s.spent = true
    b.hp -= 1
    b.flash = 0.06
    this.fx.burst(s.x, s.y, 3, [INK.white, INK.orange], 70, 1.5)
    if (b.hp % 8 === 0) this.env.sfx('click')
    if (b.hp > 0) return
    this.score += 500 + b.tier * 250
    this.fx.burst(b.x, b.y, 90, BLAST, 170, 3)
    this.shake = 14
    this.flash = 0.6
    this.env.sfx('flare')
    this.pickups.push({ x: b.x, y: b.y })
    // A beaten boss earns a spare life, so a long run is worth fighting for
    if (this.lives < 5) this.lives += 1
    this.foes.length = 0
    this.boss = null
  }

  private moveEnemies() {
    this.enemies.forEach((e) => {
      e.t += TICK
      e.flash = Math.max(0, e.flash - TICK)
      if (e.t < 0) return
      moveEnemy(e, this.px)
      if (e.every > 0 && e.y > 0 && e.y < 170 && (e.shoot -= TICK) <= 0) this.enemyFire(e)
      if (this.alive && Math.abs(e.x - this.px) < 10 && Math.abs(e.y - this.py) < 10) {
        e.hp = 0
        this.fx.burst(e.x, e.y, 12, BLAST, 90)
        this.hurt()
      }
    })
    keep(this.enemies, (e) => e.hp > 0 && !offScreen(e))
  }

  private enemyFire(e: Enemy) {
    e.shoot = e.every * (0.8 + this.env.random() * 0.5)
    const angle = this.alive ? Math.atan2(this.py - e.y, this.px - e.x) : Math.PI / 2
    aimed(this.foes, e.x, e.y + 6, angle, Math.min(100, 60 + this.wave * 3))
  }

  private moveBoss() {
    const b = this.boss
    if (!b) return
    stepBoss(b, (boss) => {
      bossVolley(boss, this.foes, this.px, this.py, this.env.random)
      this.env.sfx('whoosh')
    })
    if (this.alive && Math.abs(b.x - this.px) < 30 && Math.abs(b.y - this.py) < 14) this.hurt()
  }

  private moveFoes() {
    this.foes.forEach((f) => {
      f.x += f.vx * TICK
      f.y += f.vy * TICK
      const dx = f.x - this.px
      const dy = f.y - this.py
      // The ship's real body is much smaller than its picture
      if (this.alive && dx * dx + dy * dy < 36) {
        f.spent = true
        this.hurt()
      }
    })
    keep(this.foes, (f) => !f.spent && f.y > TOP - 8 && f.y < FIELD.h + 8 && f.x > -8 && f.x < FIELD.w + 8)
  }

  private hurt() {
    if (this.invuln > 0 || !this.alive) return
    this.lives -= 1
    this.alive = false
    this.weapon = Math.max(1, this.weapon - 1)
    this.fx.burst(this.px, this.py, 30, BLAST, 130, 2.5)
    this.shake = 9
    this.flash = 0.3
    this.env.sfx('thud')
    this.foes.length = 0
    if (this.lives <= 0) this.ending = 1.4
    else this.respawn = 1
  }

  private movePickups() {
    this.pickups.forEach((p) => {
      p.y += 38 * TICK
      if (!this.alive || Math.abs(p.x - this.px) > 11 || Math.abs(p.y - this.py) > 11) return
      p.y = FIELD.h + 99
      this.env.sfx('beep')
      if (this.weapon < MAX_WEAPON) this.weapon += 1
      else this.score += 100
      this.score += 50
      this.fx.burst(this.px, this.py, 10, [INK.green, INK.white], 80, 1.5)
    })
    keep(this.pickups, (p) => p.y < FIELD.h + 10)
  }

  private nextWave() {
    if (this.boss || this.enemies.length > 0) return
    if ((this.rest -= TICK) > 0) return
    this.wave += 1
    this.banner = 2
    this.rest = 1.3
    if (isBossWave(this.wave)) {
      this.boss = makeBoss(this.wave)
      this.env.sfx('alarm')
    } else this.enemies.push(...buildWave(this.wave, this.env.random))
  }

  draw(ctx: CanvasRenderingContext2D) {
    clear(ctx, INK.black)
    ctx.save()
    ctx.translate(Math.sin(this.time * 97) * this.shake * 0.4, Math.cos(this.time * 83) * this.shake * 0.4)
    drawStars(ctx, this.stars)
    drawPickups(ctx, this.pickups, this.time)
    this.enemies.forEach((e) => e.t >= 0 && drawEnemy(ctx, e, this.time))
    if (this.boss) drawBoss(ctx, this.boss, this.time)
    this.shots.forEach((s) => rect(ctx, s.x - 1, s.y - 4, 2, 8, INK.green))
    drawFoes(ctx, this.foes)
    if (this.alive && (this.invuln <= 0 || Math.floor(this.time * 16) % 2 === 0)) drawPlayer(ctx, this.px, this.py, this.bank, this.recoil, this.time)
    this.fx.draw(ctx)
    ctx.restore()
    if (this.flash > 0) {
      ctx.globalAlpha = Math.min(0.5, this.flash)
      rect(ctx, 0, 0, FIELD.w, FIELD.h, INK.white)
      ctx.globalAlpha = 1
    }
    drawHud(ctx, this.score, this.lives, this.wave, this.boss)
    this.drawNotes(ctx)
  }

  /** Words that fade away and never sit over the ship */
  private drawNotes(ctx: CanvasRenderingContext2D) {
    if (this.banner > 0) {
      const boss = isBossWave(this.wave)
      if (!boss || Math.floor(this.time * 6) % 2 === 0) text(ctx, boss ? 'WARNING' : `WAVE ${this.wave}`, FIELD.w / 2, 40, boss ? INK.red : INK.white, 12)
    }
    if (!this.fired && this.time < 6) {
      text(ctx, 'ARROWS MOVE  -  HOLD A TO FIRE', FIELD.w / 2, 228, INK.yellow, 9)
    }
  }
}

export const starfield: GameDef = {
  id: 'starfield',
  title: 'Starfield',
  hint: 'arrows move · hold a to fire',
  icon: drawIcon,
  create: (env) => new StarfieldGame(env),
}

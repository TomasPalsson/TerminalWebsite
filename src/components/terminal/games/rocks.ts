import { INK, clear, line, rect, text } from './draw'
import { FIELD, TICK, type Game, type GameDef, type GameEnv, type Input } from './game'
import { POINTS, RADIUS, TOP, Sparks, drawRock, drawShip, makeRock, waveCount, waveSpeed, wrapDist, wrapX, wrapY, wrapped, type Rock } from './rocksParts'

const TURN = 4.2
const THRUST = 150
const TOP_SPEED = 170
const BULLET_SPEED = 280
const BULLET_LIFE = 0.85
const MAX_BULLETS = 4
const FIRE_GAP = 0.2
const START_SHIELD = 3.2
const RESPAWN_SHIELD = 2.4
const EXTRA_LIFE_EVERY = 5000
const SHIP_SIZE = 9
const CENTER = { x: FIELD.w / 2, y: TOP + (FIELD.h - TOP) / 2 }

type Bullet = { x: number; y: number; vx: number; vy: number; life: number }

export class RocksGame implements Game {
  score = 0
  over: Game['over'] = null
  lives = 3
  wave = 0
  rocks: Rock[] = []
  bullets: Bullet[] = Array.from({ length: MAX_BULLETS }, () => ({ x: 0, y: 0, vx: 0, vy: 0, life: 0 }))
  ship = { x: CENTER.x, y: CENTER.y, vx: 0, vy: 0, a: -Math.PI / 2 }
  alive = true
  /** Seconds the ship cannot be hurt, after launch or respawn */
  shield = START_SHIELD
  private time = 0
  private gun = 0
  private thrusting = false
  private mourning = 0
  private waveWait: number | null = null
  private shake = 0
  private flash = 0
  private nextLife = EXTRA_LIFE_EVERY
  private sparks = new Sparks()

  constructor(private env: GameEnv) {
    this.spawnWave()
  }

  step(input: Input) {
    this.time += TICK
    this.shield = Math.max(0, this.shield - TICK)
    this.shake = Math.max(0, this.shake - TICK * 2.5)
    this.flash = Math.max(0, this.flash - TICK * 3)
    this.sparks.step(TICK)
    this.rocks.forEach((rock) => this.drift(rock))
    if (this.alive) this.fly(input)
    else this.mourn()
    this.bullets.forEach((b) => this.flyBullet(b))
    this.shoot()
    if (this.alive && this.shield === 0) this.crash()
    this.nextWave()
  }

  private drift(rock: Rock) {
    rock.x = wrapX(rock.x + rock.vx * TICK)
    rock.y = wrapY(rock.y + rock.vy * TICK)
    rock.angle += rock.spin * TICK
  }

  private fly(input: Input) {
    const { ship } = this
    const { held, pressed } = input
    ship.a += ((held.has('right') ? 1 : 0) - (held.has('left') ? 1 : 0)) * TURN * TICK
    this.thrusting = held.has('up')
    if (this.thrusting) {
      ship.vx += Math.cos(ship.a) * THRUST * TICK
      ship.vy += Math.sin(ship.a) * THRUST * TICK
      this.exhaust()
    }
    // A touch of drag keeps the inertia learnable; down brakes hard
    const drag = Math.exp(-(held.has('down') ? 3 : 0.35) * TICK)
    ship.vx *= drag
    ship.vy *= drag
    const speed = Math.hypot(ship.vx, ship.vy)
    if (speed > TOP_SPEED) {
      ship.vx *= TOP_SPEED / speed
      ship.vy *= TOP_SPEED / speed
    }
    ship.x = wrapX(ship.x + ship.vx * TICK)
    ship.y = wrapY(ship.y + ship.vy * TICK)
    this.gun = Math.max(0, this.gun - TICK)
    if (pressed.has('a') || (held.has('a') && this.gun === 0)) this.fire()
  }

  private exhaust() {
    const { ship } = this
    const [bx, by] = [ship.x - Math.cos(ship.a) * 7, ship.y - Math.sin(ship.a) * 7]
    this.sparks.burst(this.env.random, bx, by, 1, 50, 0.3, INK.orange)
  }

  private fire() {
    const free = this.bullets.find((b) => b.life <= 0)
    if (!free) return
    const { ship } = this
    const [dx, dy] = [Math.cos(ship.a), Math.sin(ship.a)]
    Object.assign(free, { x: ship.x + dx * SHIP_SIZE, y: ship.y + dy * SHIP_SIZE, vx: dx * BULLET_SPEED + ship.vx * 0.5, vy: dy * BULLET_SPEED + ship.vy * 0.5, life: BULLET_LIFE })
    this.gun = FIRE_GAP
    this.env.sfx('blip')
  }

  private flyBullet(b: Bullet) {
    if (b.life <= 0) return
    b.life -= TICK
    b.x = wrapX(b.x + b.vx * TICK)
    b.y = wrapY(b.y + b.vy * TICK)
  }

  private shoot() {
    for (const b of this.bullets) {
      if (b.life <= 0) continue
      const i = this.rocks.findIndex((rock) => wrapDist(b.x, b.y, rock.x, rock.y) < RADIUS[rock.size] * 0.9 + 1.5)
      if (i < 0) continue
      b.life = 0
      this.smash(i)
    }
  }

  private smash(i: number) {
    const rock = this.rocks[i]
    this.rocks.splice(i, 1)
    this.addScore(POINTS[rock.size])
    const big = rock.size
    this.sparks.burst(this.env.random, rock.x, rock.y, 6 + big * 5, 60 + big * 25, 0.6, big === 1 ? INK.orange : INK.white)
    this.shake = Math.max(this.shake, 0.12 * big)
    this.env.sfx(big === 3 ? 'thud' : big === 2 ? 'crunch' : 'clink')
    if (rock.size === 1) return
    const heading = Math.atan2(rock.vy, rock.vx)
    // Pieces fly apart and faster than their parent, so a split is a small danger and a small thrill
    const speed = waveSpeed(this.wave) * (1.3 + this.env.random() * 0.5)
    for (const turn of [-0.7, 0.7]) this.rocks.push(makeRock(this.env.random, rock.x, rock.y, (rock.size - 1) as Rock['size'], speed, heading + turn))
  }

  private addScore(points: number) {
    this.score += points
    if (this.score < this.nextLife) return
    this.nextLife += EXTRA_LIFE_EVERY
    this.lives += 1
    this.env.sfx('chime')
  }

  private crash() {
    const { ship } = this
    if (!this.rocks.some((rock) => wrapDist(ship.x, ship.y, rock.x, rock.y) < RADIUS[rock.size] * 0.75 + 3)) return
    this.alive = false
    this.lives -= 1
    this.mourning = this.lives > 0 ? 1.3 : 1.8
    this.sparks.burst(this.env.random, ship.x, ship.y, 40, 130, 1.1, INK.white)
    this.sparks.burst(this.env.random, ship.x, ship.y, 20, 90, 0.9, INK.orange)
    this.shake = 1
    this.flash = 0.5
    this.env.sfx('buzz')
  }

  private mourn() {
    this.mourning -= TICK
    if (this.mourning > 0) return
    if (this.lives <= 0) {
      this.over = 'lost'
      return
    }
    // Wait for an empty middle (for a few seconds at most), so a respawn is never a trap
    const clear = !this.rocks.some((rock) => wrapDist(CENTER.x, CENTER.y, rock.x, rock.y) < RADIUS[rock.size] + 40)
    if (!clear && this.mourning > -3) return
    this.ship = { x: CENTER.x, y: CENTER.y, vx: 0, vy: 0, a: -Math.PI / 2 }
    this.alive = true
    this.shield = RESPAWN_SHIELD
  }

  private nextWave() {
    if (this.rocks.length > 0) return
    if (this.waveWait === null) {
      this.waveWait = 1.5
      this.env.sfx('chime')
    }
    this.waveWait -= TICK
    if (this.waveWait > 0) return
    this.waveWait = null
    this.spawnWave()
  }

  private spawnWave() {
    this.wave += 1
    const from = this.alive ? this.ship : CENTER
    for (let n = 0; n < waveCount(this.wave); n++) {
      let x = 0
      let y = 0
      // Never on top of the ship: a new wave starts with room to breathe
      for (let tries = 0; tries < 12; tries++) {
        x = this.env.random() * FIELD.w
        y = TOP + this.env.random() * (FIELD.h - TOP)
        if (wrapDist(x, y, from.x, from.y) > 90) break
      }
      this.rocks.push(makeRock(this.env.random, x, y, 3, waveSpeed(this.wave) * (0.7 + this.env.random() * 0.6)))
    }
  }

  draw(ctx: CanvasRenderingContext2D) {
    clear(ctx, INK.black)
    ctx.save()
    // Shake from a smooth wobble, not randomness: draw must not change the game
    const s = this.shake * this.shake * 6
    ctx.translate(Math.sin(this.time * 90) * s, Math.cos(this.time * 77) * s)
    this.rocks.forEach((rock) => drawRock(ctx, rock))
    this.drawBullets(ctx)
    this.drawPilot(ctx)
    this.sparks.draw(ctx)
    ctx.restore()
    if (this.flash > 0) {
      ctx.globalAlpha = this.flash * 0.5
      rect(ctx, 0, 0, FIELD.w, FIELD.h, INK.white)
      ctx.globalAlpha = 1
    }
    this.drawHud(ctx)
  }

  private drawBullets(ctx: CanvasRenderingContext2D) {
    for (const b of this.bullets) {
      if (b.life <= 0) continue
      wrapped(b.x, b.y, 4, (x, y) => line(ctx, x, y, x - b.vx * 0.02, y - b.vy * 0.02, INK.yellow, 2.5))
    }
  }

  private drawPilot(ctx: CanvasRenderingContext2D) {
    const { ship } = this
    if (!this.alive) return
    ctx.globalAlpha = this.shield > 0 && Math.floor(this.time * 12) % 2 ? 0.35 : 1
    const flame = this.thrusting ? 0.5 + 0.35 * Math.sin(this.time * 70) : 0
    wrapped(ship.x, ship.y, 12, (x, y) => drawShip(ctx, x, y, ship.a, SHIP_SIZE, INK.green, flame))
    ctx.globalAlpha = 1
    if (this.time < 4) {
      ctx.globalAlpha = Math.min(1, 4 - this.time)
      // A backing strip keeps the words readable even when a rock drifts behind them
      rect(ctx, 0, FIELD.h - 18, FIELD.w, 18, INK.night)
      text(ctx, 'LEFT/RIGHT turn   UP thrust   A fire', FIELD.w / 2, FIELD.h - 9, INK.grey, 10)
      ctx.globalAlpha = 1
    }
  }

  private drawHud(ctx: CanvasRenderingContext2D) {
    rect(ctx, 0, 0, FIELD.w, TOP, INK.night)
    rect(ctx, 0, TOP - 1, FIELD.w, 1, INK.slate)
    text(ctx, String(this.score).padStart(5, '0'), 6, TOP / 2, INK.white, 10, 'left')
    for (let i = 0; i < Math.min(this.lives, 8); i++) drawShip(ctx, 120 + i * 13, TOP / 2 + 1, -Math.PI / 2, 4.5, INK.green)
    text(ctx, `WAVE ${this.wave}`, FIELD.w - 6, TOP / 2, INK.grey, 10, 'right')
  }
}

const ICON_ROCK: Rock = { x: 31, y: 14, vx: 0, vy: 0, size: 2, angle: 0, spin: 0, shape: [1.5, 1.1, 1.4, 0.9, 1.5, 1.2, 1.6, 1, 1.45, 1.1, 1.5].map((v) => v * 0.8) }

export const rocks: GameDef = {
  id: 'rocks',
  title: 'Rocks',
  hint: 'left/right turn · up thrust · a fire',
  icon: (ctx) => {
    rect(ctx, 0, 0, 48, 36, INK.black)
    drawRock(ctx, ICON_ROCK)
    drawRock(ctx, { ...ICON_ROCK, x: 40, y: 29, size: 1 })
    line(ctx, 19, 19, 24, 15, INK.yellow, 2.5)
    drawShip(ctx, 11, 25, -0.7, 8, INK.green)
  },
  create: (env) => new RocksGame(env),
}

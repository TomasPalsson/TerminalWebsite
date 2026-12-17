import { INK, clamp, rect } from './draw'
import { FIELD, TICK, type Game, type GameDef, type GameEnv, type Input } from './game'
import {
  CAM_D, CAM_H, DRAW, GRASS, HORIZON, LOOKS, PLAYER_Z, PX, RUMBLE, ROAD, ROAD_COLORS, SEG,
  buildTrack, drawCarRear, drawGate, drawHud, drawProp, drawSky, drawSpeed, quad, wrap, type CarLook, type Track,
} from './racerParts'

const MAX = 9500
/** What the car does on its own; holding up (or the button) goes for the rest */
const CRUISE = 0.78
const START_TIME = 35
const CP_SEGS = 900
const LIMIT = 1.9
const LANES = [-0.58, 0, 0.58]
const LANE_SPEED = [0.3, 0.36, 0.26]
const MID = FIELD.w / 2
const CAR_Y = HORIZON + (CAM_D / PLAYER_Z) * CAM_H * PX
const SHOTS = 64
const SPARK = ['#ffe14d', '#ff9d3c', '#ffffff', '#6f8c97', '#9a6238', '#4dff8e', '#ff77c0', '#4aa8ff']

type Car = { z: number; lane: number; speed: number; look: CarLook; passed: boolean }

/** Seconds added at a checkpoint; shrinks as the race goes on, but never below what a clean run needs */
export const bonusFor = (stage: number) => Math.max(18, 29 - stage * 1.5)

/** Which lane the next car takes: never the last free one, so there is always a way through */
export function pickLane(cars: readonly Pick<Car, 'z' | 'lane'>[], z: number, random: () => number) {
  const taken = [false, false, false]
  cars.forEach((c) => {
    if (Math.abs(c.z - z) < 3500) taken[c.lane] = true
  })
  const used = [0, 1, 2].filter((lane) => taken[lane])
  const pool = used.length >= 2 ? used : [0, 1, 2]
  return pool[Math.floor(random() * pool.length)]
}

export class Race implements Game {
  score = 0
  over: Game['over'] = null
  pos = 0
  speed = 0
  x = 0
  time = START_TIME
  stage = 0
  cars: Car[] = []
  nextCp = CP_SEGS * SEG
  ending = 0
  bump = 0
  private track: Track
  private nextCar = 30000
  private clock = 0
  private lean = 0
  private braking = false
  private lastBeep = 99
  private shake = 0
  private jolt = { x: 0, y: 0 }
  private flash = { amount: 0, color: '255,255,255' }
  private pop = { text: '', life: 0 }
  private scroll = 0
  private parts = { x: new Float32Array(SHOTS), y: new Float32Array(SHOTS), vx: new Float32Array(SHOTS), vy: new Float32Array(SHOTS), life: new Float32Array(SHOTS), color: new Uint8Array(SHOTS), head: 0 }
  private sx = new Float32Array(DRAW + 2)
  private sy = new Float32Array(DRAW + 2)
  private sw = new Float32Array(DRAW + 2)
  private clip = new Float32Array(DRAW + 2)
  private seen = new Uint8Array(DRAW + 2)

  constructor(private env: GameEnv) {
    this.track = buildTrack(env.random)
  }

  step(input: Input) {
    if (this.over) return
    this.clock += TICK
    if (this.ending > 0) this.coast()
    else {
      this.steer(input)
      this.throttle(input)
      this.pos += this.speed * TICK
      this.countDown()
      this.traffic()
      this.scenery()
      this.checkpoint()
    }
    this.effects()
    this.score = Math.floor(this.pos / 100)
  }

  private curveHere() {
    return this.track.curve[wrap(Math.floor((this.pos + PLAYER_Z) / SEG), this.track.n)]
  }

  private steer({ held, pointer }: Input) {
    const pct = this.speed / MAX
    let dir = (held.has('right') ? 1 : 0) - (held.has('left') ? 1 : 0)
    // A mouse over the picture steers toward itself, until a key is used
    if (dir === 0 && pointer) dir = clamp(((pointer.x - MID) / 110 - this.x) * 4, -1, 1)
    this.lean += (dir - this.lean) * 0.25
    this.x += dir * 2 * (0.35 + 0.65 * pct) * TICK
    // The bend throws the car outward, harder with speed
    this.x -= this.curveHere() * pct * pct * 0.38 * TICK
    this.x = clamp(this.x, -LIMIT, LIMIT)
    this.scroll += this.curveHere() * pct * 90 * TICK
  }

  private throttle({ held, pointer }: Input) {
    const gas = held.has('up') || held.has('a') || Boolean(pointer?.down)
    const off = Math.abs(this.x) > 1.05
    const top = off ? 0.3 : gas ? 1 : CRUISE
    const pct = this.speed / MAX
    this.braking = held.has('down') && this.speed > 500
    if (held.has('down')) this.speed -= MAX * TICK
    else if (pct < top) this.speed += MAX * 0.3 * (1.2 - pct) * TICK
    else this.speed -= MAX * (off ? 0.6 : 0.2) * TICK
    this.speed = clamp(this.speed, 0, MAX)
  }

  private countDown() {
    this.time -= TICK
    if (this.time < 6 && this.time > 0 && Math.ceil(this.time) !== this.lastBeep) {
      this.lastBeep = Math.ceil(this.time)
      this.env.sfx('beep')
    }
    if (this.time > 0) return
    this.time = 0
    this.ending = 1.8
    this.env.sfx('buzz')
    this.say('TIME UP')
  }

  private coast() {
    this.speed = Math.max(0, this.speed - MAX * 0.55 * TICK)
    this.pos += this.speed * TICK
    this.ending -= TICK
    if (this.ending <= 0) this.over = 'lost'
  }

  private checkpoint() {
    if (this.pos + PLAYER_Z < this.nextCp) return
    const bonus = bonusFor(this.stage)
    this.time += bonus
    this.stage += 1
    this.nextCp += CP_SEGS * SEG
    this.lastBeep = 99
    this.env.sfx('chime')
    this.say(`CHECKPOINT +${bonus}s`)
    this.flash = { amount: 0.5, color: '255,255,255' }
    for (let k = 0; k < 24; k++) this.emit(MID + (this.env.random() - 0.5) * 120, 60, (this.env.random() - 0.5) * 160, this.env.random() * 80, 1.2, 2 + (k % 6))
  }

  private say(message: string) {
    this.pop = { text: message, life: 1.6 }
  }

  private traffic() {
    const front = this.pos + PLAYER_Z
    this.spawn()
    let kept = 0
    this.cars.forEach((car) => {
      car.z += car.speed * TICK
      const dx = this.x - LANES[car.lane]
      const reach = car.look.truck ? 0.3 : 0.24
      if (this.bump <= 0 && Math.abs(car.z - front) < 230 && Math.abs(dx) < reach) this.crash(car.speed * 0.5, dx >= 0 ? 1 : -1)
      if (!car.passed && car.z < front - 250) {
        car.passed = true
        // Close shaves feel good, so say so
        if (Math.abs(dx) < 0.55 && this.speed > 3000) this.closeCall()
      }
      if (car.z > this.pos - 3000) this.cars[kept++] = car
    })
    this.cars.length = kept
  }

  private closeCall() {
    this.env.sfx('whoosh')
    this.say('CLOSE!')
    this.flash = { amount: 0.18, color: '255,225,77' }
  }

  private spawn() {
    const edge = this.pos + DRAW * SEG + 1200
    this.nextCar = Math.max(this.nextCar, this.pos + DRAW * SEG)
    while (this.nextCar < edge) {
      this.addCar(this.nextCar)
      // Pairs come once the road gets busy
      if (this.stage > 0 && this.env.random() < 0.12 + 0.05 * this.stage) this.addCar(this.nextCar + 500)
      this.nextCar += (5500 + this.env.random() * 5500) / (1 + 0.1 * this.stage)
    }
  }

  private addCar(z: number) {
    const lane = pickLane(this.cars, z, this.env.random)
    const look = LOOKS[Math.floor(this.env.random() * LOOKS.length)]
    const speed = Math.min(0.5, LANE_SPEED[lane] + 0.012 * this.stage) * MAX
    this.cars.push({ z, lane, speed, look, passed: false })
  }

  private scenery() {
    if (this.bump > 0) return
    const i = wrap(Math.floor((this.pos + PLAYER_Z) / SEG), this.track.n)
    for (let side = 0; side < 2; side++) {
      const kind = this.track.prop[i * 2 + side]
      const at = (side ? 1 : -1) * this.track.propX[i * 2 + side]
      if ((kind === 2 || kind === 3) && Math.abs(this.x - at) < 0.22) this.crash(this.speed * 0.35, this.x < at ? -1 : 1)
    }
  }

  private crash(cap: number, push: number) {
    this.speed = Math.min(this.speed, cap)
    this.x = clamp(this.x + push * 0.14, -LIMIT, LIMIT)
    this.bump = 0.9
    this.shake = 1
    this.flash = { amount: 0.35, color: '255,90,82' }
    this.env.sfx('thud')
    for (let k = 0; k < 18; k++) this.emit(MID + (this.env.random() - 0.5) * 30, CAR_Y - 12, (this.env.random() - 0.5) * 260, -this.env.random() * 160, 0.6, k % 3)
  }

  private emit(x: number, y: number, vx: number, vy: number, life: number, color: number) {
    const p = this.parts
    const k = p.head
    p.head = (k + 1) % SHOTS
    p.x[k] = x
    p.y[k] = y
    p.vx[k] = vx
    p.vy[k] = vy
    p.life[k] = life
    p.color[k] = color
  }

  private effects() {
    const pct = this.speed / MAX
    const off = Math.abs(this.x) > 1.05
    this.bump = Math.max(0, this.bump - TICK)
    this.shake = Math.max(0, this.shake - TICK * 2.5)
    this.flash.amount = Math.max(0, this.flash.amount - TICK * 1.6)
    this.pop.life = Math.max(0, this.pop.life - TICK)
    const rough = (off && this.speed > 1500 ? 1.4 : 0) + Math.max(0, pct - 0.8) * 3 + this.shake * 5
    this.jolt = { x: (this.env.random() - 0.5) * rough, y: (this.env.random() - 0.5) * rough }
    const tick = Math.round(this.clock / TICK)
    if (off && this.speed > 1500 && tick % 3 === 0) this.emit(MID + (this.env.random() - 0.5) * 36, CAR_Y - 2, (this.env.random() - 0.5) * 70, -30 - this.env.random() * 60, 0.45, 4)
    if (this.braking && this.speed > 3500 && tick % 3 === 0) this.emit(MID + (this.env.random() - 0.5) * 30, CAR_Y - 2, (this.env.random() - 0.5) * 40, -20, 0.4, 3)
    const p = this.parts
    for (let k = 0; k < SHOTS; k++) {
      if (p.life[k] <= 0) continue
      p.life[k] -= TICK
      p.x[k] += p.vx[k] * TICK
      p.y[k] += p.vy[k] * TICK
      p.vy[k] += 420 * TICK
    }
  }

  /** Projects the near edge of every segment ahead and paints the ground, back to front through hills */
  private drawRoad(ctx: CanvasRenderingContext2D) {
    const t = this.track
    const base = Math.floor(this.pos / SEG)
    const height = this.heightAt(this.pos + PLAYER_Z)
    let bend = 0
    let lean = -t.curve[wrap(base, t.n)] * ((this.pos - base * SEG) / SEG)
    let top: number = FIELD.h
    for (let n = 0; n <= DRAW + 1; n++) {
      const abs = base + n
      const i = wrap(abs, t.n)
      const z = abs * SEG - this.pos
      this.clip[n] = top
      this.seen[n] = z > CAM_D ? 1 : 0
      if (z > CAM_D) {
        const s = CAM_D / z
        this.sx[n] = MID + s * (bend - this.x * ROAD) * PX
        this.sy[n] = Math.round(HORIZON + s * (CAM_H + height - t.y[i]) * PX)
        this.sw[n] = s * ROAD * PX
        if (n > 0 && this.seen[n - 1] && this.sy[n] < this.sy[n - 1] && this.sy[n] < top) {
          this.paintSegment(ctx, n - 1, abs - 1)
          top = this.sy[n]
        }
      }
      bend += lean
      lean += t.curve[i]
    }
  }

  private heightAt(z: number) {
    const i = Math.floor(z / SEG)
    const a = this.track.y[wrap(i, this.track.n)]
    const b = this.track.y[wrap(i, this.track.n) + 1]
    return a + (b - a) * ((z - i * SEG) / SEG)
  }

  private paintSegment(ctx: CanvasRenderingContext2D, n: number, abs: number) {
    const { sx, sy, sw } = this
    const stripe = Math.floor(abs / 3) % 2
    const zone = this.track.zone[wrap(abs, this.track.n)]
    rect(ctx, 0, sy[n + 1], FIELD.w, sy[n] - sy[n + 1], GRASS[zone][stripe])
    quad(ctx, sx[n], sy[n], sw[n] * 1.13, sx[n + 1], sy[n + 1], sw[n + 1] * 1.13, RUMBLE[stripe])
    quad(ctx, sx[n], sy[n], sw[n], sx[n + 1], sy[n + 1], sw[n + 1], ROAD_COLORS[stripe])
    if (stripe) {
      for (const lane of [-1 / 3, 1 / 3]) quad(ctx, sx[n] + lane * sw[n], sy[n], sw[n] * 0.02, sx[n + 1] + lane * sw[n + 1], sy[n + 1], sw[n + 1] * 0.02, '#e8e8d8')
    }
  }

  private drawSprites(ctx: CanvasRenderingContext2D) {
    const base = Math.floor(this.pos / SEG)
    const gate = this.nextCp / SEG - base
    for (let n = DRAW; n >= 1; n--) {
      if (!this.seen[n]) continue
      ctx.save()
      if (this.clip[n] < this.sy[n]) {
        ctx.beginPath()
        ctx.rect(0, 0, FIELD.w, this.clip[n])
        ctx.clip()
      }
      this.drawSides(ctx, n, base + n)
      if (n === gate) drawGate(ctx, this.sx[n], this.sy[n], this.sw[n])
      this.cars.forEach((car) => {
        if (Math.floor(car.z / SEG) - base === n) this.drawTraffic(ctx, car, n)
      })
      ctx.restore()
    }
  }

  private drawSides(ctx: CanvasRenderingContext2D, n: number, abs: number) {
    const i = wrap(abs, this.track.n)
    for (let side = 0; side < 2; side++) {
      const kind = this.track.prop[i * 2 + side]
      if (!kind) continue
      const u = this.sw[n] / ROAD
      drawProp(ctx, kind, this.sx[n] + (side ? 1 : -1) * this.track.propX[i * 2 + side] * this.sw[n], this.sy[n], u)
    }
  }

  private drawTraffic(ctx: CanvasRenderingContext2D, car: Car, n: number) {
    const t = (car.z - Math.floor(car.z / SEG) * SEG) / SEG
    const mix = (list: Float32Array) => list[n] + (list[n + 1] - list[n]) * t
    const w = mix(this.sw)
    const width = (car.look.truck ? 360 : 300) * (w / ROAD)
    drawCarRear(ctx, mix(this.sx) + LANES[car.lane] * w, mix(this.sy), width, car.look, false)
  }

  private drawPlayer(ctx: CanvasRenderingContext2D) {
    const pct = this.speed / MAX
    const bob = Math.sin(this.clock * (10 + pct * 40)) * 0.7 * pct
    const spin = this.bump > 0.4 ? Math.sin(this.clock * 50) * 3 : 0
    const look: CarLook = { body: INK.red, roof: '#c73a33', truck: false }
    drawCarRear(ctx, MID + spin + this.lean * 2, CAR_Y + bob, 40, look, this.braking, this.lean * 2.5)
  }

  private drawParticles(ctx: CanvasRenderingContext2D) {
    const p = this.parts
    for (let k = 0; k < SHOTS; k++) {
      if (p.life[k] > 0) rect(ctx, p.x[k], p.y[k], 3, 3, [SPARK[0], SPARK[1], SPARK[2], '#9aa7ad', INK.brown, ...SPARK.slice(2)][p.color[k]])
    }
  }

  draw(ctx: CanvasRenderingContext2D) {
    ctx.save()
    ctx.translate(this.jolt.x, this.jolt.y)
    drawSky(ctx, this.scroll)
    rect(ctx, -4, HORIZON, FIELD.w + 8, FIELD.h, GRASS[this.track.zone[wrap(Math.floor(this.pos / SEG), this.track.n)]][0])
    this.drawRoad(ctx)
    this.drawSprites(ctx)
    rect(ctx, 0, HORIZON - 1, FIELD.w, 4, 'rgba(255,180,114,0.5)')
    drawSpeed(ctx, this.speed / MAX, this.clock)
    this.drawPlayer(ctx)
    this.drawParticles(ctx)
    ctx.restore()
    if (this.flash.amount > 0) rect(ctx, 0, 0, FIELD.w, FIELD.h, `rgba(${this.flash.color},${this.flash.amount.toFixed(2)})`)
    drawHud(ctx, { time: this.time, score: this.score, kmh: Math.round((this.speed / MAX) * 220), clock: this.clock, pop: this.pop })
  }
}

export const racer: GameDef = {
  id: 'racer',
  title: 'Racer',
  hint: 'left/right steer · up flat out · down brakes',
  icon: (ctx) => {
    rect(ctx, 0, 0, 48, 16, '#e0808a')
    rect(ctx, 0, 10, 48, 6, '#ffb472')
    ;[[6, 6], [20, 3], [34, 5]].forEach(([x, h]) => rect(ctx, x, 16 - h - 4, 12, h + 4, '#5a5a8c'))
    rect(ctx, 0, 16, 48, 20, '#37783f')
    quad(ctx, 24, 16, 2, 24, 36, 22, '#d23b30')
    quad(ctx, 24, 16, 1.5, 24, 36, 20, '#454a52')
    ;[19, 24, 30].forEach((y, k) => rect(ctx, 23.5 - k * 0.2, y, 1 + k * 0.6, 2 + k, '#e8e8d8'))
    rect(ctx, 19, 29, 11, 5, INK.red)
    rect(ctx, 22, 26, 5, 4, '#c73a33')
    rect(ctx, 20, 30, 3, 1, '#ffe14d')
    rect(ctx, 26, 30, 3, 1, '#ffe14d')
    rect(ctx, 38, 3, 5, 5, '#ffe9a8')
  },
  create: (env) => new Race(env),
}

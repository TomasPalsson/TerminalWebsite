import { seededRandom } from '../../random'
import { FIRST, LAND, chooseSite, type Ground, type Spot } from './ptarmigansGround'

/**
 * What a covey of ptarmigans does, with no graphics in it. Left alone they stand about on the snow, peck at it,
 * look round and shuffle a few steps. When somebody comes near they stop and press themselves flat, trusting their
 * white; nearer still and they all burst up at once, fly low and fast to open snow further off, glide the last of
 * it on set wings and drop in. Feed it `step(dt, eye)`; read `birds`; drain `events`.
 */

/** Nearer than this to any of them and they crouch; nearer than FLUSH and they are off */
export const WARY = 10
export const FLUSH = 4.2
/** How far from the middle of the covey one strays */
export const SPREAD = 2.2
/** Metres a second on the wing, and the wingbeats a second that drive it */
export const SPEED = 10
export const BEATS = 13
const WALK = 0.3
/** Radians a second a bird in the air can swing its body round */
const SWING = 18

type Doing = 'stand' | 'peck' | 'look' | 'walk'
type Flight = { x0: number; z0: number; y0: number; x1: number; z1: number; y1: number; t: number; dur: number; high: number; bow: number }

export type Bird = {
  aloft: boolean
  x: number
  /** Height of its feet */
  y: number
  z: number
  yaw: number
  /** Nose up, and rolled into a turn: only on the wing */
  pitch: number
  bank: number
  /** 0 upright on its legs, 1 laid out flat along its way as a bird flies */
  level: number
  /** 0..1 head down at the snow; head turned, radians; 0..1 legs folded away under it */
  peck: number
  turn: number
  tuck: number
  /** 0 wings shut, 1 spread; where in the beat they are, radians; 0 beating, 1 held out stiff and bowed */
  spread: number
  beat: number
  glide: number
  doing: Doing
  /** Seconds of this left */
  until: number
  glance: number
  goal: Spot
  /** Seconds until it goes up; Infinity while it means to stay */
  leaveIn: number
  flight: Flight | null
}

export type CoveyEvent = { kind: 'whirr' | 'croak' | 'land'; x: number; z: number; bird: number }

const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a))
const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v))
const towards = (from: number, to: number, k: number) => from + (to - from) * Math.min(1, k)

/** The share of a flight spent getting up to speed */
const SPRING = 0.1
/**
 * How far along its flight a bird is after a share `u` of the time: up to speed in a few wingbeats, then slowing all
 * the way in. The start only stretches time, so the bird is never faster than it would be had it left at full speed.
 */
export function along(u: number): number {
  const t = clamp(u, 0, 1)
  const begun = ((1 + SPRING * SPRING) * t ** 3) / (t * t + SPRING * SPRING)
  return 1 - (1 - begun) ** 1.6
}
/** How high above the snow, 0..1, at a share `s` of the way: up steeply, the top a third of the way, then a long slant down */
export const rise = (s: number) => Math.sin(Math.PI * clamp(s, 0, 1) ** 0.7)

export class Covey {
  readonly birds: Bird[]
  readonly events: CoveyEvent[] = []
  /** The middle of where they are, or are bound for */
  site: Spot
  time = 0
  private random: () => number
  private eye: Spot = { x: 1e4, z: 1e4 }
  private croakIn = Infinity

  constructor(seed = 5, count = 5, private readonly ground: Ground = LAND, site: Spot = FIRST) {
    this.random = seededRandom(seed)
    this.site = { ...site }
    this.birds = []
    for (let i = 0; i < count; i++) this.birds.push(this.hatch(this.place(this.birds)))
  }

  /** A spot near the middle of the site that is not on top of anybody already given one */
  private place(taken: { goal: Spot }[]): Spot {
    let spot = this.site
    for (let k = 0; k < 20; k++) {
      const [a, r] = [this.random() * Math.PI * 2, (0.3 + 0.7 * Math.sqrt(this.random())) * SPREAD * 0.8]
      spot = { x: this.site.x + Math.sin(a) * r, z: this.site.z + Math.cos(a) * r }
      if (taken.every((b) => Math.hypot(b.goal.x - spot.x, b.goal.z - spot.z) > 0.7)) break
    }
    return spot
  }

  private hatch(at: Spot): Bird {
    return {
      aloft: false, x: at.x, y: this.ground.height(at.x, at.z), z: at.z, yaw: this.random() * Math.PI * 2, pitch: 0, bank: 0, level: 0,
      peck: 0, turn: 0, tuck: 0.3, spread: 0, beat: this.random() * 6, glide: 0, doing: 'stand', until: this.random() * 4, glance: 0,
      goal: at, leaveIn: Infinity, flight: null,
    }
  }

  /** How many are on the wing */
  get flying(): number {
    return this.birds.filter((b) => b.aloft).length
  }

  /** True from the moment they are frightened until the last has come down */
  get flushed(): boolean {
    return this.birds.some((b) => b.aloft || b.leaveIn < Infinity)
  }

  /** A fright from somewhere: a snowball among them */
  startle() {
    if (!this.flushed) this.flush()
  }

  step(dt: number, eye: Spot) {
    this.eye = eye
    let left = clamp(dt, 0, 5)
    while (left > 1e-6) {
      const h = Math.min(left, 0.05)
      this.tick(h)
      left -= h
    }
  }

  private near(): number {
    return Math.min(...this.birds.map((b) => Math.hypot(b.x - this.eye.x, b.z - this.eye.z)))
  }

  private tick(h: number) {
    this.time += h
    const near = this.near()
    if (near < FLUSH && !this.flushed) this.flush()
    if ((this.croakIn -= h) < 0) {
      this.croakIn = Infinity
      const caller = this.birds.findIndex((b) => b.aloft)
      if (caller >= 0) this.emit('croak', caller)
    }
    this.birds.forEach((b, i) => {
      if (b.aloft) return this.fly(b, i, h)
      this.stay(b, h, near < WARY)
      b.y = this.ground.height(b.x, b.z)
      if ((b.leaveIn -= h) <= 0) this.takeOff(b, i)
    })
  }

  private emit(kind: CoveyEvent['kind'], bird: number) {
    this.events.push({ kind, x: this.birds[bird].x, z: this.birds[bird].z, bird })
  }

  /** All up, the nearest to the fright first and the rest in the same breath, bound for one new place */
  private flush() {
    const from = { ...this.site }
    this.site = chooseSite(from, this.eye, this.random, this.ground)
    const order = this.birds.map((b) => b).sort((a, b) => Math.hypot(a.x - this.eye.x, a.z - this.eye.z) - Math.hypot(b.x - this.eye.x, b.z - this.eye.z))
    const taken: { goal: Spot }[] = []
    order.forEach((b, k) => {
      b.leaveIn = 0.02 + k * 0.09 + this.random() * 0.12
      b.goal = this.place(taken)
      taken.push(b)
    })
    this.croakIn = 0.5 + this.random() * 0.4
  }

  private takeOff(b: Bird, i: number) {
    const [x1, z1] = [b.goal.x, b.goal.z]
    const far = Math.hypot(x1 - b.x, z1 - b.z)
    b.flight = {
      x0: b.x, z0: b.z, y0: b.y, x1, z1, y1: this.ground.height(x1, z1), t: 0, dur: far / SPEED + 0.7,
      high: 2 + this.random() * 1.4, bow: (this.random() - 0.5) * 0.16 * far,
    }
    b.aloft = true
    b.leaveIn = Infinity
    if (this.flying === 1) this.emit('whirr', i)
  }

  /** Low over the snow in a shallow curve: beating hard at first, then stiff-winged, then a flurry to set down */
  private fly(b: Bird, i: number, h: number) {
    const f = b.flight
    if (!f) return
    f.t += h
    const u = Math.min(1, f.t / f.dur)
    const s = along(u)
    const side = Math.sin(Math.PI * s) * f.bow
    const [dx, dz] = [f.x1 - f.x0, f.z1 - f.z0]
    const far = Math.hypot(dx, dz) || 1
    const [x, z] = [f.x0 + dx * s + (dz / far) * side, f.z0 + dz * s - (dx / far) * side]
    const y = Math.max(this.ground.height(x, z), f.y0 + (f.y1 - f.y0) * s) + f.high * rise(s)
    const run = Math.hypot(x - b.x, z - b.z)
    if (run > 1e-5) {
      const turn = wrap(Math.atan2(x - b.x, z - b.z) - b.yaw)
      b.bank = towards(b.bank, clamp(turn / h, -1, 1) * -0.5, h * 6)
      // Follows its way exactly once it is going; coming off the snow it swings round to it in a wingbeat or two
      b.yaw += clamp(turn, -SWING * h, SWING * h)
      b.pitch = towards(b.pitch, clamp(Math.atan2(y - b.y, run), -0.5, 0.75), h * 9)
    }
    Object.assign(b, { x, y, z })
    const landing = f.dur - f.t < 0.45
    b.level = towards(b.level, landing ? 0.25 : 1, h * (landing ? 5 : 9))
    b.spread = towards(b.spread, 1, h * 16)
    b.glide = towards(b.glide, u > 0.5 && !landing ? 1 : 0, h * 6)
    b.beat += h * BEATS * Math.PI * 2
    b.tuck = towards(b.tuck, landing ? 0.2 : 1, h * 8)
    b.peck = towards(b.peck, 0, h * 8)
    b.turn = towards(b.turn, 0, h * 8)
    if (u >= 1) this.land(b, i)
  }

  private land(b: Bird, i: number) {
    b.aloft = false
    b.flight = null
    Object.assign(b, { x: b.goal.x, z: b.goal.z, y: this.ground.height(b.goal.x, b.goal.z), doing: 'look', until: 1.5 + this.random() * 2, glance: (this.random() - 0.5) * 2 })
    this.emit('land', i)
  }

  /** On the snow: flat and still while somebody is about, otherwise whatever it was in the middle of */
  private stay(b: Bird, h: number, wary: boolean) {
    b.level = towards(b.level, 0, h * 6)
    b.pitch = towards(b.pitch, 0, h * 8)
    b.bank = towards(b.bank, 0, h * 8)
    b.spread = towards(b.spread, 0, h * 7)
    b.glide = towards(b.glide, 0, h * 6)
    if (b.spread > 0.05) b.beat += h * BEATS * Math.PI * 2
    if (wary) return this.freeze(b, h)
    if ((b.until -= h) < 0) this.next(b)
    const pecking = b.doing === 'peck' ? Math.max(0, Math.sin(b.until * 5.2)) ** 0.6 : 0
    b.peck = towards(b.peck, pecking, h * 14)
    b.tuck = towards(b.tuck, b.doing === 'look' ? 0 : 0.3, h * 4)
    b.turn = towards(b.turn, b.doing === 'look' ? b.glance : 0, h * 7)
    if (b.doing === 'walk') this.walk(b, h)
  }

  /** Pressed to the snow with its head drawn in, one eye on whoever it is */
  private freeze(b: Bird, h: number) {
    const to = wrap(Math.atan2(this.eye.x - b.x, this.eye.z - b.z) - b.yaw)
    b.tuck = towards(b.tuck, 0.85, h * 5)
    b.peck = towards(b.peck, 0.12, h * 6)
    b.turn = towards(b.turn, clamp(to, -1.1, 1.1), h * 2)
    b.doing = 'stand'
    b.until = 1 + (b.beat % 2)
  }

  private next(b: Bird) {
    const roll = this.random()
    b.doing = roll < 0.4 ? 'peck' : roll < 0.62 ? 'walk' : roll < 0.8 ? 'look' : 'stand'
    // A bout of pecking is a few quick dabs; a look is one turn of the head, held
    b.until = b.doing === 'peck' ? (Math.PI / 5.2) * (2 + Math.floor(this.random() * 4)) : b.doing === 'walk' ? 2 + this.random() * 3 : 1 + this.random() * 2.5
    b.glance = (this.random() - 0.5) * 2.2
    if (b.doing !== 'walk') return
    const others = this.birds.filter((o) => o !== b).map((o) => ({ goal: { x: o.x, z: o.z } }))
    b.goal = this.place(others)
  }

  /** A few short steps towards a new patch, turning first, body rocking from foot to foot */
  private walk(b: Bird, h: number) {
    const [dx, dz] = [b.goal.x - b.x, b.goal.z - b.z]
    const left = Math.hypot(dx, dz)
    if (left < 0.05) return void (b.until = 0)
    const off = wrap(Math.atan2(dx, dz) - b.yaw)
    b.yaw += clamp(off, -3 * h, 3 * h)
    if (Math.abs(off) > 0.6) return
    const go = Math.min(left, WALK * h)
    b.x += (dx / left) * go
    b.z += (dz / left) * go
    b.beat += h * 9
    b.bank = 0.07 * Math.sin(b.beat)
  }
}

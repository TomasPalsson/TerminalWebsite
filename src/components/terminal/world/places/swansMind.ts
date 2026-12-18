import { seededRandom } from '../../random'
import { BEDS, inward, onTheirIce, type Bed } from './swansLayout'
import { atRest, SWING, type Pose } from './swansPose'

/** Asleep with the bill under a wing; lying awake; on its feet; walking off; walking back to where it lay */
export type Mode = 'sleep' | 'rest' | 'up' | 'away' | 'home'
export type SwanEvent = { kind: 'call'; swan: number; x: number; z: number }
type Spot = { x: number; z: number }

/** Nearer than this (metres) one that is awake keeps its eye on whoever it is; further off it minds its own feathers */
export const WATCH = 17
/** Nearer than this they get to their feet, and the lightest sleeper calls */
export const RISE = 7.5
/** Nearer than this they walk off, until there is this much room again */
export const FLEE = 4
const CLEAR = 6.5
/** With nobody nearer than this for a while they walk back and lie down */
const CALM = 12
const PATIENCE = 5
/** Metres a second at a walk and when frightened, and how fast they turn (radians a second) */
const WALK = 0.45
const HURRY = 0.95
const TURN = 2.2
/** Radians of the step cycle per metre walked, for a swan of size 1: its leg is a hand long and swings `SWING` either way */
const PACE = Math.PI / (2 * 0.2 * Math.sin(SWING))
/** One whoop, and the breath before the next (seconds) */
export const WHOOP = 0.42
const GAP = 0.14
/** As far as the head turns to look at somebody */
const NECK_TURN = 1.9

const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a))
const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v))
/** Moves a value towards a goal by no more than `by` */
const towards = (value: number, goal: number, by: number) => value + clamp(goal - value, -by, by)

export class Swan {
  mode: Mode
  x: number
  z: number
  yaw: number
  readonly pose: Pose = atRest()
  /** Left out on this device: it does nothing and is in nobody's way */
  hidden = false
  /** Seconds in this mode, and seconds of fright left after a snowball */
  private t = 0
  private fright = 0
  /** Whoops still to come, seconds until the next one starts, and seconds since the last one started */
  private whoops = 0
  private breath = 0
  private since = 9
  /** What it does lying awake with nobody about: where it looks, whether it preens, and for how long yet */
  private glance = 0
  private preening = false
  private idle: number

  constructor(readonly index: number, readonly bed: Bed, private readonly random: () => number) {
    this.x = bed.x
    this.z = bed.z
    this.yaw = bed.yaw
    this.mode = 'sleep'
    this.pose.tuck = 1
    this.idle = 2 + random() * 4
    this.pose.breath = random() * 6
  }

  private go(mode: Mode) {
    this.mode = mode
    this.t = 0
  }

  /** `count` whoops, the first after `wait` seconds */
  cry(count: number, wait = 0) {
    if (this.whoops > 0) return
    this.whoops = count
    this.breath = wait
  }

  /** A snowball, or anything else that sends it off at once */
  startle() {
    this.fright = 3.5
    this.cry(3, this.random() * 0.4)
  }

  /** Another swan called: a sleeper lifts its head, one on its feet may answer */
  hears() {
    if (this.mode === 'sleep') this.go('rest')
    else if (this.mode === 'up' && this.since > 4 && this.random() < 0.6) this.cry(2, 0.5 + this.random() * 0.6)
  }

  /** `others` are the swans it keeps clear of when it walks: itself among them */
  step(dt: number, walker: Spot, others: readonly Swan[], events: SwanEvent[]) {
    this.t += dt
    this.fright = Math.max(0, this.fright - dt)
    const [dx, dz] = [walker.x - this.x, walker.z - this.z]
    const far = Math.hypot(dx, dz)
    this.decide(far)
    if (this.mode === 'away' && this.pose.sit < 0.25) this.flee(dt, dx / (far || 1), dz / (far || 1), others)
    else if (this.mode === 'home' && this.pose.sit < 0.25) this.goHome(dt)
    else this.pose.stride = towards(this.pose.stride, 0, dt * 4)
    this.carry(dt, wrap(Math.atan2(dx, dz) - this.yaw), far)
    this.voice(dt, events)
  }

  private decide(far: number) {
    const scared = this.fright > 0
    if (this.mode === 'sleep' && (far < this.bed.wakes || scared)) this.go('rest')
    else if (this.mode === 'rest' && (far < RISE || scared)) {
      this.go('up')
      this.cry(this.index === 0 ? 3 : 2, this.index * 0.5)
    } else if (this.mode === 'rest' && far > this.bed.wakes + 4 && this.t > 9 + this.index * 3) this.go('sleep')
    else if (this.mode === 'up' && (far < FLEE || scared)) this.go('away')
    else if (this.mode === 'up' && far > CALM && this.t > PATIENCE) this.go('home')
    else if (this.mode === 'away' && far > CLEAR && !scared && this.t > 1) this.go('up')
    else if (this.mode === 'home' && far < RISE) this.go('up')
    // The one that keeps watch goes on calling for as long as somebody stands close
    if (this.mode === 'up' && this.index === 0 && far < RISE && this.since > 6 + this.random() * 4) this.cry(2)
  }

  /** Away from the walker and from each other, and never off the ice: with the shore behind it, along it or out over the lake */
  private flee(dt: number, tx: number, tz: number, others: readonly Swan[]) {
    let [ux, uz] = [-tx, -tz]
    for (const other of others) {
      const [ox, oz] = [this.x - other.x, this.z - other.z]
      const gap = Math.hypot(ox, oz)
      if (other === this || other.hidden || gap > 1.3 || gap < 1e-3) continue
      ux += (ox / gap) * (1.3 - gap) * 2
      uz += (oz / gap) * (1.3 - gap) * 2
    }
    if (!onTheirIce(this.x + ux * 1.5, this.z + uz * 1.5)) {
      const [ix, iz] = inward(this.x, this.z)
      ux = ux * 0.35 + ix
      uz = uz * 0.35 + iz
    }
    this.walk(dt, ux, uz, this.fright > 0 ? HURRY : WALK)
  }

  /** Back to where it lay, then round to how it lay, then down */
  private goHome(dt: number) {
    const [hx, hz] = [this.bed.x - this.x, this.bed.z - this.z]
    if (Math.hypot(hx, hz) > 0.12) return this.walk(dt, hx, hz, Math.min(WALK, Math.hypot(hx, hz) * 1.5 + 0.1))
    const off = wrap(this.bed.yaw - this.yaw)
    this.yaw += clamp(off, -TURN * 0.6 * dt, TURN * 0.6 * dt)
    // It shuffles round on the spot
    this.pose.step += dt * 7
    this.pose.stride = towards(this.pose.stride, Math.abs(off) > 0.08 ? 0.5 : 0, dt * 4)
    if (Math.abs(off) < 0.08) this.go('rest')
  }

  private walk(dt: number, ux: number, uz: number, speed: number) {
    const off = wrap(Math.atan2(ux, uz) - this.yaw)
    this.yaw += clamp(off, -TURN * dt, TURN * dt)
    // It hardly moves until it faces the way it is going
    const v = speed * Math.max(0, Math.cos(off)) ** 2
    const [nx, nz] = [this.x + Math.sin(this.yaw) * v * dt, this.z + Math.cos(this.yaw) * v * dt]
    const free = onTheirIce(nx, nz) || this.mode === 'home'
    if (free) [this.x, this.z] = [nx, nz]
    this.pose.step += ((free ? v : 0) * dt * PACE) / this.bed.size + Math.abs(clamp(off, -TURN * dt, TURN * dt)) * 3
    this.pose.stride = towards(this.pose.stride, free && v > 0.05 ? 1 : Math.abs(off) > 0.1 ? 0.5 : 0, dt * 4)
  }

  /** Brings the pose towards what the mode asks for: `bearing` is where the walker is, from straight ahead */
  private carry(dt: number, bearing: number, far: number) {
    const pose = this.pose
    const down = this.mode === 'sleep' || this.mode === 'rest'
    pose.sit = towards(pose.sit, down ? 1 : 0, dt / (down ? 1.6 : 1.1))
    pose.tuck = towards(pose.tuck, this.mode === 'sleep' ? 1 : 0, dt / (this.mode === 'sleep' ? 2.4 : 1.3))
    pose.ease = towards(pose.ease, this.mode === 'rest' ? 1 : this.mode === 'up' ? 0 : 0.45, dt / 0.9)
    pose.breath += dt * (down ? 1.5 : 2.6)
    const watching = this.mode !== 'sleep' && far < WATCH
    if (this.mode === 'rest' && !watching) this.pass(dt)
    else this.preening = false
    const look = this.mode === 'home' ? 0 : watching ? clamp(bearing, -NECK_TURN, NECK_TURN) : this.glance
    pose.look += (look - pose.look) * Math.min(1, dt * 3.5)
    pose.preen = towards(pose.preen, this.preening ? 1 : 0, dt / 0.9)
  }

  /** Passing the time: a look round, a go at its feathers, or nothing */
  private pass(dt: number) {
    if ((this.idle -= dt) > 0) return
    const pick = this.random()
    this.preening = pick < 0.35
    this.glance = pick > 0.6 ? (this.random() - 0.5) * 2.4 : 0
    this.idle = this.preening ? 2.5 + this.random() * 2.5 : 3 + this.random() * 5
  }

  /** The whoops it has been told to give, one after the other: each lifts the bill */
  private voice(dt: number, events: SwanEvent[]) {
    this.since += dt
    if (this.whoops > 0 && (this.breath -= dt) <= 0 && this.mode !== 'sleep') {
      this.whoops--
      this.breath = WHOOP + GAP
      this.since = 0
      events.push({ kind: 'call', swan: this.index, x: this.x, z: this.z })
    }
    const sounding = this.since < WHOOP ? 0.7 + 0.3 * Math.sin((this.since / WHOOP) * Math.PI) : this.whoops > 0 ? 0.7 : 0
    this.pose.call = towards(this.pose.call, sounding, dt * 5)
  }
}

/** The swans together: each minds itself, and they hear one another */
export class Flock {
  readonly swans: Swan[]
  readonly events: SwanEvent[] = []

  constructor(seed = 12) {
    const random = seededRandom(seed)
    this.swans = BEDS.map((bed, i) => new Swan(i, bed, random))
  }

  /** `shown` is how many of them this device has (the first so many): the others stay as they are */
  step(dt: number, walker: Spot, shown = this.swans.length) {
    const heard = this.events.length
    for (const swan of this.swans) {
      swan.hidden = swan.index >= shown
      if (!swan.hidden) swan.step(dt, walker, this.swans, this.events)
    }
    for (let e = heard; e < this.events.length; e++) {
      for (const swan of this.swans) if (!swan.hidden && swan.index !== this.events[e].swan) swan.hears()
    }
  }

  /** A snowball among them */
  startle() {
    for (const swan of this.swans) swan.startle()
  }
}

import type { NeckPose } from './horsesRig'

/** Where somebody stands, on the ground plane */
export type Visitor = { x: number; z: number }
export type HorseSound = 'snort' | 'neigh' | 'crunch'
type Mode = 'graze' | 'look' | 'walk' | 'greet' | 'stroked' | 'eat' | 'tolt' | 'settle'

/** They notice somebody this close, in metres */
export const NOTICE = 8
/** The one that comes to meet you stops this far off */
export const GREET_STOP = 2.1
/** ... and walks no further than this to get there */
const GREET_WALK = 5.5
export const TOLT_RADIUS = 9
export const TOLT_SPEED = 3.4
/** Radians a second it turns at most as it sets off: a quarter turn on the spot takes a horse a second and a half */
const PIVOT = 1.1
export const WALK_SPEED = 1
const TOLT_SECONDS = 26
/** The herd stays within this of home */
export const HOME_RADIUS = 6.5

const smooth = (k: number) => {
  const c = Math.min(1, Math.max(0, k))
  return c * c * (3 - 2 * c)
}
const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a))
const ease = (dt: number, rate: number) => 1 - Math.exp(-dt * rate)

/** How the head is held for a number from 0 (grazing) through 0.55 (at ease) to 1 (head high, looking) */
export function neckFor(head: number, gaze: number): NeckPose {
  const k = Math.min(1, Math.max(0, head))
  const down = k < 0.55
  const bend = down ? 1.45 * (1 - k / 0.55) : -0.25 * ((k - 0.55) / 0.45)
  const flex = down ? -0.65 * (1 - k / 0.55) : -0.2 * ((k - 0.55) / 0.45)
  return { bend, flex, yaw: gaze }
}

/** One horse and what it does with its day: graze, shift to a fresh patch, look up at a visitor, meet it, be stroked, eat, tolt */
export class Wanderer {
  x: number
  z: number
  heading: number
  /** Metres a second, as it actually moves */
  speed = 0
  /** Radians a second it is turning, for banking */
  turn = 0
  /** Metres walked since the start, for the legs to count strides by */
  travelled = 0
  /** 0 grazing, 0.55 at ease, 1 head high */
  head = 0.05
  /** Turn of the head and ears towards whatever it looks at, from straight ahead */
  gaze = 0
  /** 0 ears at rest, 1 pricked */
  ears = 0.3
  /** How much of an apple is left in its mouth, 1 to 0 */
  apple = 0
  mode: Mode = 'graze'
  /** Sounds it made since the last time somebody collected them */
  sounds: HorseSound[] = []
  private clock = 0
  private modeAt = 0
  private nextAt = 6
  private lookUp = 0
  private target = { x: 0, z: 0 }
  private started = { x: 0, z: 0 }
  private cool = 0
  private bites = 0
  /** The ring it tolts round; `off` is how far it still has to turn to face the way it is going */
  private run = { cx: 0, cz: 0, angle: 0, from: 0, dir: 1 as 1 | -1, dist: 0, off: 0 }

  constructor(x: number, z: number, heading: number, private random: () => number, private home: Visitor) {
    this.x = x
    this.z = z
    this.heading = heading
    this.nextAt = 3 + random() * 8
  }

  private enter(mode: Mode, seconds = 0) {
    this.mode = mode
    this.modeAt = this.clock
    this.nextAt = seconds
  }

  /** Seconds since the mode began */
  private get age() {
    return this.clock - this.modeAt
  }

  distanceTo(v: Visitor) {
    return Math.hypot(v.x - this.x, v.z - this.z)
  }

  private bearing(v: Visitor) {
    return Math.atan2(v.x - this.x, v.z - this.z)
  }

  /** Looks up at a visitor it has just noticed */
  alert() {
    if (this.mode === 'graze' || this.mode === 'walk') this.enter('look', 4 + this.random() * 3)
  }

  /** Goes to meet a visitor, a few steps and no further */
  greet() {
    if (this.mode !== 'graze' && this.mode !== 'look' && this.mode !== 'walk') return
    this.started = { x: this.x, z: this.z }
    this.enter('greet')
  }

  /** Stroked: the head comes down towards the visitor and it snorts */
  stroke() {
    if (this.mode === 'tolt' || this.mode === 'settle') return
    this.enter('stroked', 3.4)
    this.sounds.push('snort')
  }

  /** Offered an apple: eats it in three bites */
  feed() {
    if (this.mode === 'tolt' || this.mode === 'settle') return
    this.enter('eat', 3.2)
    this.apple = 1
    this.bites = 0
  }

  /** Sets off in a circle round a visitor, then settles. Takes over from anything else. */
  tolt(v: Visitor) {
    if (this.mode === 'tolt') return
    const angle = Math.atan2(this.z - v.z, this.x - v.x)
    const dir = this.random() < 0.5 ? 1 : -1
    const off = wrap(Math.atan2(-Math.sin(angle) * dir, Math.cos(angle) * dir) - this.heading)
    this.run = { cx: v.x, cz: v.z, angle, from: Math.hypot(this.x - v.x, this.z - v.z), dir, dist: 0, off }
    this.apple = 0
    this.enter('tolt', TOLT_SECONDS)
    this.sounds.push('neigh')
  }

  step(dt: number, visitor: Visitor | null, others: readonly Wanderer[]) {
    const dtc = Math.min(dt, 0.1)
    if (!(dtc > 0)) return
    this.clock += dtc
    this.cool = Math.max(0, this.cool - dtc)
    const [px, pz] = [this.x, this.z]
    if (this.mode === 'tolt') this.stepTolt(dtc)
    else this.stepFree(dtc, visitor, others)
    const moved = Math.hypot(this.x - px, this.z - pz)
    this.speed += (moved / dtc - this.speed) * ease(dtc, 8)
    this.travelled += moved
  }

  private stepFree(dt: number, visitor: Visitor | null, others: readonly Wanderer[]) {
    let [head, gaze, ears, speed, aim] = [0.05, 0, 0.3, 0, this.heading]
    const near = visitor && this.distanceTo(visitor) < NOTICE
    const rel = visitor ? wrap(this.bearing(visitor) - this.heading) : 0
    const at = visitor ? this.bearing(visitor) : this.heading
    if (this.mode === 'graze') [head, ears] = this.graze(near, others)
    else if (this.mode === 'walk') [head, ears, speed, aim] = this.walking(near)
    else if (this.mode === 'look') [head, gaze, ears, aim] = this.looking(visitor, rel, at)
    else if (this.mode === 'greet') [head, gaze, ears, speed, aim] = this.greeting(visitor, rel, at)
    else if (this.mode === 'stroked') [head, gaze, ears, aim] = this.contentment(visitor, rel, at, 0.34)
    else if (this.mode === 'eat') [head, gaze, ears, aim] = this.eating(visitor, rel, at)
    else [head, gaze, ears] = this.settling()
    if (this.mode === 'graze' && this.lookUp > this.clock) [head, ears] = [0.8, 0.8]
    this.head += (head - this.head) * ease(dt, 2.2)
    this.gaze += (Math.max(-1.1, Math.min(1.1, gaze)) - this.gaze) * ease(dt, 3)
    this.ears += (ears - this.ears) * ease(dt, 5)
    this.walk(dt, aim, speed, others)
  }

  /** Turns towards `aim` and goes at `speed`, keeping off the others */
  private walk(dt: number, aim: number, speed: number, others: readonly Wanderer[]) {
    const before = this.heading
    const diff = wrap(aim - this.heading)
    const slow = 1 - 0.7 * smooth(Math.abs(diff) / 1.4)
    this.heading += Math.max(-1, Math.min(1, diff)) * Math.min(1, dt * 2.2) * (speed > 0.05 ? 1 : 0.6)
    const go = speed * slow
    this.x += Math.sin(this.heading) * go * dt
    this.z += Math.cos(this.heading) * go * dt
    for (const other of others) {
      if (other === this) continue
      const [dx, dz] = [this.x - other.x, this.z - other.z]
      const d = Math.hypot(dx, dz)
      if (d < 1.5 && d > 1e-3) {
        this.x += (dx / d) * (1.5 - d) * Math.min(1, dt * 3)
        this.z += (dz / d) * (1.5 - d) * Math.min(1, dt * 3)
      }
    }
    this.turn += (wrap(this.heading - before) / dt - this.turn) * ease(dt, 6)
  }

  private graze(near: boolean | null, others: readonly Wanderer[]): [number, number] {
    if (near && this.cool === 0) this.alert()
    if (this.mode === 'graze' && this.age > this.nextAt) {
      if (this.random() < 0.35) this.lookUp = this.clock + 1.6 + this.random() * 2
      if (this.random() < 0.55) this.pickSpot(others)
      this.modeAt = this.clock
      this.nextAt = 5 + this.random() * 10
    }
    return [0.04, 0.3]
  }

  /** A patch of snow within the home ground, away from the others */
  private pickSpot(others: readonly Wanderer[]) {
    for (let i = 0; i < 12; i++) {
      const a = this.random() * Math.PI * 2
      const r = Math.sqrt(this.random()) * HOME_RADIUS
      const [x, z] = [this.home.x + Math.cos(a) * r, this.home.z + Math.sin(a) * r]
      const far = Math.hypot(x - this.x, z - this.z) > 2.5
      if (far && others.every((o) => o === this || Math.hypot(o.x - x, o.z - z) > 2.2)) {
        this.target = { x, z }
        this.enter('walk')
        return
      }
    }
  }

  private walking(near: boolean | null): [number, number, number, number] {
    if (near && this.cool === 0) {
      this.alert()
      return [0.8, 0.8, 0, this.heading]
    }
    const d = Math.hypot(this.target.x - this.x, this.target.z - this.z)
    const aim = Math.atan2(this.target.x - this.x, this.target.z - this.z)
    if (d < 0.4) {
      this.enter('graze')
      this.nextAt = 5 + this.random() * 9
      return [0.1, 0.3, 0, aim]
    }
    return [0.55, 0.4, WALK_SPEED * smooth(this.age / 1.2) * smooth(d / 1.2 + 0.25), aim]
  }

  private looking(v: Visitor | null, rel: number, at: number): [number, number, number, number] {
    const close = v ? this.distanceTo(v) : Infinity
    const bored = this.age > this.nextAt && close > 3.5
    if (!v || close > NOTICE + 4 || bored) {
      this.cool = 18
      this.enter('graze')
      this.nextAt = 3 + this.random() * 5
    }
    return [1, rel * 0.8, 1, Math.abs(rel) > 0.9 ? at : this.heading]
  }

  private greeting(v: Visitor | null, rel: number, at: number): [number, number, number, number, number] {
    if (!v) {
      this.enter('look', 4)
      return [0.9, 0, 1, 0, this.heading]
    }
    const d = this.distanceTo(v)
    const walked = Math.hypot(this.x - this.started.x, this.z - this.started.z)
    if (d <= GREET_STOP + 0.15 || walked > GREET_WALK) {
      this.enter('look', 12)
      return [0.9, rel * 0.8, 1, 0, at]
    }
    return [0.85, rel * 0.8, 1, WALK_SPEED * 1.1 * smooth(this.age / 1) * smooth((d - GREET_STOP) / 1.5 + 0.2), at]
  }

  private contentment(v: Visitor | null, rel: number, at: number, head: number): [number, number, number, number] {
    if (this.age > this.nextAt) this.enter('look', 8)
    return [head, rel, 0.7, v ? at : this.heading]
  }

  private eating(v: Visitor | null, rel: number, at: number): [number, number, number, number] {
    const bitesDue = Math.min(3, Math.floor((this.age - 0.5) / 0.6) + 1)
    while (this.bites < bitesDue) {
      this.bites += 1
      this.sounds.push('crunch')
      this.apple = Math.max(0, 1 - this.bites / 3)
    }
    if (this.age > this.nextAt) {
      this.apple = 0
      this.enter('look', 9)
    }
    return [0.4, rel, 0.8, v ? at : this.heading]
  }

  private settling(): [number, number, number] {
    if (this.age > this.nextAt) {
      this.sounds.push('snort')
      this.cool = 10
      this.enter('look', 5)
    }
    return [0.9, 0, 0.8]
  }

  private stepTolt(dt: number) {
    const t = this.age
    const r = this.run
    // It turns to face its way before it goes: on the spot, stepping round, and no faster than a horse can
    const v = TOLT_SPEED * smooth(t / 3) * smooth((TOLT_SECONDS - t) / 4) * (1 - 0.9 * smooth(Math.abs(r.off) / 1.2))
    // Out to the ring over the first metres it covers, not over the first seconds: it does not back away while it turns
    r.dist += v * dt
    const radius = r.from + (TOLT_RADIUS - r.from) * smooth(r.dist / 9)
    r.angle += (r.dir * v * dt) / Math.max(radius, 3)
    const [px, pz] = [this.x, this.z]
    // Eases to the ring rather than jumping onto it
    const [tx, tz] = [r.cx + Math.cos(r.angle) * radius, r.cz + Math.sin(r.angle) * radius]
    this.x += (tx - this.x) * Math.min(1, dt * 6)
    this.z += (tz - this.z) * Math.min(1, dt * 6)
    const [dx, dz] = [this.x - px, this.z - pz]
    if (Math.hypot(dx, dz) > 1e-4) {
      const before = this.heading
      r.off = wrap(Math.atan2(dx, dz) - this.heading)
      this.heading += Math.max(-PIVOT * dt, Math.min(PIVOT * dt, r.off * Math.min(1, dt * 4)))
      this.turn += (wrap(this.heading - before) / dt - this.turn) * ease(dt, 6)
    }
    this.head += (0.78 - this.head) * ease(dt, 2)
    this.gaze += (0 - this.gaze) * ease(dt, 3)
    this.ears += (0.6 - this.ears) * ease(dt, 4)
    if (t > TOLT_SECONDS) this.enter('settle', 2.5)
  }

  /** Neck as held right now */
  get neck(): NeckPose {
    return neckFor(this.head, this.gaze)
  }
}

/** Three of them, and who notices whom: one comes to meet a visitor, the others look up */
export class Herd {
  readonly horses: Wanderer[]
  private greeted = false
  private away = 0

  constructor(spots: [number, number, number][], random: () => number, home: Visitor) {
    this.horses = spots.map(([x, z, h]) => new Wanderer(x, z, h, random, home))
  }

  /** The horse closest to a visitor, found without making a list each frame */
  nearestTo(v: Visitor): Wanderer {
    let best = this.horses[0]
    for (const h of this.horses) if (h.distanceTo(v) < best.distanceTo(v)) best = h
    return best
  }

  step(dt: number, visitor: Visitor | null) {
    const nearest = visitor ? this.nearestTo(visitor) : null
    const close = visitor && nearest ? nearest.distanceTo(visitor) < NOTICE : false
    this.away = close ? 0 : this.away + dt
    if (this.away > 12) this.greeted = false
    if (close && nearest && !this.greeted && nearest.mode !== 'tolt') {
      nearest.greet()
      this.greeted = true
    }
    for (const horse of this.horses) horse.step(dt, visitor, this.horses)
  }
}

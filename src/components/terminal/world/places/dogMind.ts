/**
 * The farm dog's mind. Sámur waits by the farm door, comes to meet whoever walks up, and then follows them wherever
 * they go: trotting behind, running to catch up, sitting down when they stand still, and going home when they are
 * lost from sight. A pat asks for a trick. Pure numbers: the body that shows it is dogBody.ts.
 */

export type Pt = { x: number; z: number }
export type Trick = 'paw' | 'rollover' | 'playDead'
export type Mood = 'wait' | 'come' | 'heel' | 'sit' | 'trick' | 'home'
export type DogEvent = 'bark' | 'yip'

/** Seconds each trick takes, the length of its clip */
export const TRICKS: Record<Trick, number> = { paw: 6.4, rollover: 8, playDead: 8.4 }
const ORDER: Trick[] = ['paw', 'rollover', 'playDead']

/** A visitor this near the door is gone to meet */
export const NOTICE = 11
/** Where a following dog likes to be: no nearer than the first, trotting to keep within the second */
const [NEAR, EASY] = [1.5, 2.6]
/** Further than this and it runs */
const FAR = 6.5
/** Out of sight this far away: the dog gives up and goes home */
export const LOST = 75
/** Metres a second: walk, trot, run */
export const PACE = { walk: 1.1, trot: 2.6, run: 6.2 }
const TURN = 5
/** Closer to where it is going than this counts as there */
const ARRIVED = 0.03
/** The visitor has to stand still this long before the dog sits */
const SETTLE = 3.5
/** Standing visitors drift less than this, metres a second */
const STILL = 0.25
/** Stopped by water or a wall, it tries again once the visitor has moved this far */
const RETRY = 2.5

const angleDiff = (a: number, b: number) => Math.atan2(Math.sin(a - b), Math.cos(a - b))
const approach = (from: number, to: number, step: number) => (Math.abs(to - from) <= step ? to : from + Math.sign(to - from) * step)

/** Keeps a step on land and out of things: given where it was and where it wants to be, says where it gets to */
export type Step = (from: Pt, to: Pt) => Pt

export class DogMind {
  x: number
  z: number
  /** Which way the body points, radians about y: 0 is +z */
  heading: number
  /** Metres a second over the ground right now */
  speed = 0
  mood: Mood = 'wait'
  trick: Trick | null = null
  /** 0..1 how hard the tail goes */
  wag = 0.2
  /** Where the head would like to look, as a turn from the body's heading and a lift, radians */
  look = { yaw: 0, pitch: 0 }
  readonly events: DogEvent[] = []

  /** What it has said since this was last asked, and forgets it */
  said(): DogEvent[] {
    return this.events.splice(0)
  }
  private timer = 0
  private still = 0
  private next = 0
  private last: Pt | null = null
  private stuck = 0
  /** Where the visitor was when the way to them turned out to be barred */
  private blocked: Pt | null = null

  constructor(readonly home: Pt & { heading: number }, private readonly random: () => number = Math.random) {
    this.x = home.x
    this.z = home.z
    this.heading = home.heading
  }

  /** True while the hindquarters are on the ground */
  get sitting(): boolean {
    return this.mood === 'wait' || this.mood === 'sit'
  }

  /** The label a pat would carry right now */
  get offer(): Trick {
    return ORDER[this.next]
  }

  /** A pat: the dog does its next trick, if it is close and not already in the middle of one */
  pet(): Trick | null {
    if (this.mood === 'trick' || this.mood === 'home') return null
    this.trick = ORDER[this.next]
    this.next = (this.next + 1) % ORDER.length
    this.mood = 'trick'
    this.timer = TRICKS[this.trick]
    this.speed = 0
    this.wag = 1
    this.events.push('yip')
    return this.trick
  }

  update(dt: number, visitor: Pt, step: Step) {
    const [dx, dz] = [visitor.x - this.x, visitor.z - this.z]
    const away = Math.hypot(dx, dz)
    const drift = this.last ? Math.hypot(visitor.x - this.last.x, visitor.z - this.last.z) / Math.max(dt, 1e-3) : 0
    this.last = { x: visitor.x, z: visitor.z }
    this.still = drift < STILL ? this.still + dt : 0
    this.timer -= dt
    this.decide(away)
    this.watch(dx, dz, away, dt)
    if (this.mood === 'come' || this.mood === 'heel') this.go(visitor, away, dt, step, NEAR)
    else if (this.mood === 'home') this.go(this.home, Math.hypot(this.home.x - this.x, this.home.z - this.z), dt, step, 0.15)
    else this.speed = approach(this.speed, 0, dt * 8)
    this.wag = approach(this.wag, this.mood === 'wait' ? (away < NOTICE * 2 ? 0.35 : 0.1) : this.mood === 'home' ? 0.15 : away < 4 ? 0.9 : 0.5, dt * 1.5)
  }

  /** Moves from one mood to the next */
  private decide(away: number) {
    switch (this.mood) {
      case 'wait':
        if (away < NOTICE) this.greet()
        break
      case 'come':
        if (away < EASY) this.mood = 'heel'
        else if (away > LOST) this.mood = 'home'
        break
      case 'heel':
        if (away > LOST) this.mood = 'home'
        else if (away < EASY && this.still > SETTLE) this.mood = 'sit'
        break
      case 'sit':
        if (away > EASY + 0.8 && !this.barred()) this.mood = 'heel'
        break
      case 'trick':
        if (this.timer <= 0) {
          this.trick = null
          this.mood = 'sit'
          this.still = SETTLE
        }
        break
      case 'home':
        if (away < NOTICE * 0.6) this.greet()
        else if (Math.hypot(this.home.x - this.x, this.home.z - this.z) < 0.3) this.settle()
        break
    }
  }

  /** Still no way through: the visitor has not moved since the dog was stopped */
  private barred(): boolean {
    if (!this.blocked || !this.last) return false
    if (Math.hypot(this.last.x - this.blocked.x, this.last.z - this.blocked.z) < RETRY) return true
    this.blocked = null
    return false
  }

  private greet() {
    this.mood = 'come'
    this.wag = 1
    this.events.push('bark')
  }

  /** Back on the doorstep, facing the way it always does */
  private settle() {
    this.mood = 'wait'
    this.heading = this.home.heading
    this.speed = 0
  }

  /** The head follows the visitor; a sitting dog close by looks up */
  private watch(dx: number, dz: number, away: number, dt: number) {
    const seen = away < 30 && this.mood !== 'home' && this.mood !== 'trick'
    const yaw = seen ? Math.max(-1.1, Math.min(1.1, angleDiff(Math.atan2(dx, dz), this.heading))) : 0
    const pitch = seen ? Math.max(0, Math.min(0.7, Math.atan2(1.1, Math.max(away, 0.6)) - 0.15)) : 0
    this.look.yaw = approach(this.look.yaw, yaw, dt * 3.5)
    this.look.pitch = approach(this.look.pitch, pitch, dt * 2.5)
    // A dog that is not going anywhere turns its body once its neck has run out
    if (this.speed < 0.05 && seen && Math.abs(angleDiff(Math.atan2(dx, dz), this.heading)) > 1.2 && this.mood !== 'wait') {
      this.heading += Math.sign(angleDiff(Math.atan2(dx, dz), this.heading)) * dt * 2.2
    }
  }

  /** Heads for a point and stops `short` of it: runs when far, trots, then walks the last of it */
  private go(to: Pt, away: number, dt: number, step: Step, short: number) {
    const left = away - short
    // Faster the further behind, so it settles a couple of metres off a walker instead of trailing far back
    const want = left <= ARRIVED ? 0 : Math.min(left > FAR ? PACE.run : PACE.trot * 1.5, Math.max(PACE.walk, left * 1.6))
    this.speed = approach(this.speed, want, dt * (want > this.speed ? 5 : 9))
    if (this.speed < 0.02 || away < 1e-3) return
    const bearing = Math.atan2(to.x - this.x, to.z - this.z)
    this.heading += Math.max(-TURN * dt, Math.min(TURN * dt, angleDiff(bearing, this.heading)))
    const reach = Math.min(this.speed * dt, Math.max(0, left))
    const wanted = { x: this.x + Math.sin(this.heading) * reach, z: this.z + Math.cos(this.heading) * reach }
    const got = step(this, wanted)
    const made = Math.hypot(got.x - this.x, got.z - this.z)
    this.x = got.x
    this.z = got.z
    // Water or a wall in the way: no use treading on the spot
    this.stuck = reach > 1e-3 && made < reach * 0.3 ? this.stuck + dt : 0
    if (this.stuck > 0.6) {
      this.speed = 0
      if (this.mood === 'come' || this.mood === 'heel') {
        this.mood = 'sit'
        this.blocked = this.last && { ...this.last }
        if (this.random() < 0.5) this.events.push('bark')
      }
      this.stuck = 0
    }
  }
}

/**
 * The farm cat's mind. It sits in one of its spots and watches whoever walks by, and now and then gets up, strolls
 * to another and sits down there; one of them is up on a hay bale, which it leaps onto. A stroke makes it purr and
 * push its back up into the hand. Pure numbers: the body that shows it is catBody.ts.
 */
import { DROP, dropAt, type Drop } from './catDrop'
import type { Pt, Spot } from './catSpots'

export type CatMood = 'sit' | 'walk' | 'leap'
export type CatEvent = 'purr'

/** What the body needs to know to draw the cat */
export type CatState = {
  x: number
  z: number
  /** Which way the body points, radians about y: 0 is +z */
  heading: number
  /** Metres a second over the ground */
  speed: number
  /** Metres above the ground under it: on a perch, or in the air */
  lift: number
  /** 0 standing … 1 sat down */
  sit: number
  /** 0..1 back pushed up under a hand */
  arch: number
  /** Nose up by this much while leaping, radians */
  pitch: number
  /** 0..1 through the air: legs stretched */
  air: number
  /** Coming down off a perch, `lift` is how high its hind paws are: the fore paws reach down below them */
  onHind: boolean
  /** 0..1 gathered on its haunches: before a leap, and as it lands */
  crouch: number
  /** 0..1 how hard the tip of the tail is flicking */
  flick: number
  /** Where the head would like to look: a turn from the body's heading and a lift, radians */
  look: { yaw: number; pitch: number }
}

/** Keeps a step out of walls and the fold: given where it was and where it wants to be, says where it gets to */
export type Step = (from: Pt, to: Pt) => Pt

/** Metres a second at a stroll */
export const STROLL = 0.75
/**
 * A leap onto or off a perch: how far above the higher end it tops out, metres; seconds gathered on its haunches
 * before its feet leave the ground; and how gathered it lands, which it comes up out of in that many seconds.
 */
export const LEAP = { over: 0.2, gather: 0.32, lands: 0.85, rises: 0.4 }
/** Things fall this fast, metres a second each second: what makes a leap look thrown and not carried */
const FALLS = 9.81
/** Seconds of purring from one stroke */
export const PURR = 5
/** It sits this long in one place, seconds: at least the first, at most the sum */
const STAY = [20, 35]
/** Whoever is nearer than this is watched */
const SEEN = 16
const TURN = 4
const ARRIVED = 0.06
/** The neck turns this far and no further, radians */
export const NECK = 1.35

const angleDiff = (a: number, b: number) => Math.atan2(Math.sin(a - b), Math.cos(a - b))
const approach = (from: number, to: number, step: number) => (Math.abs(to - from) <= step ? to : from + Math.sign(to - from) * step)
const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v))

export class CatMind implements CatState {
  x: number
  z: number
  heading: number
  speed = 0
  lift: number
  sit = 1
  arch = 0
  pitch = 0
  air = 0
  onHind = false
  crouch = 0
  flick = 0
  look = { yaw: 0, pitch: 0 }
  mood: CatMood = 'sit'
  /** Seconds of purring left */
  purring = 0
  readonly events: CatEvent[] = []
  /** Index of the spot it is at or on its way to; −1 where it gave up and sat down on the way */
  spot: number
  private timer: number
  private twitch = 2
  private stuck = 0
  /** A leap in the middle: from, to, seconds since its feet left the ground, seconds up to the top and down from it */
  private jump: { from: Pt & { lift: number }; to: Pt & { lift: number }; t: number; up: number; down: number; then: CatMood; edge: number; out: number } | null = null
  private readonly drop: Drop = { along: 0, lift: 0, pitch: 0, air: 0, crouch: 0, done: false }

  constructor(private readonly spots: readonly Spot[], private readonly random: () => number = Math.random, start = 0) {
    const home = spots[start]
    this.spot = start
    this.x = home.x
    this.z = home.z
    this.heading = home.heading
    this.lift = home.up ?? 0
    this.timer = this.stay()
  }

  private stay(): number {
    return STAY[0] + this.random() * STAY[1]
  }

  /** What it has said since this was last asked, and forgets it */
  said(): CatEvent[] {
    return this.events.splice(0)
  }

  /** A hand along its back: it purrs, and stays where it is a while longer */
  stroke() {
    if (this.mood === 'leap') return
    this.purring = PURR
    this.timer = Math.max(this.timer, PURR + 3)
    this.events.push('purr')
  }

  update(dt: number, visitor: Pt, step: Step) {
    this.timer -= dt
    this.purring = Math.max(0, this.purring - dt)
    this.arch = approach(this.arch, this.purring > 0.6 ? 1 : 0, dt * 2)
    if (this.mood !== 'leap') this.crouch = approach(this.crouch, 0, dt * (LEAP.lands / LEAP.rises))
    if (this.mood === 'sit') this.sitting(dt)
    else if (this.mood === 'walk') this.walking(dt, step)
    else this.leaping(dt)
    this.watch(visitor, dt)
    this.tail(visitor, dt)
  }

  private sitting(dt: number) {
    this.speed = 0
    const home = this.spots[this.spot]
    if (home) this.heading += clamp(angleDiff(home.heading, this.heading), -2.5 * dt, 2.5 * dt)
    const turned = !home || Math.abs(angleDiff(home.heading, this.heading)) < 0.3
    if (this.timer > 0 || this.purring > 0) {
      // A stroked cat that was on its feet stays on them, pushing up into the hand
      if (turned && this.purring === 0) this.sit = approach(this.sit, 1, dt * 1.4)
      return
    }
    // Up on its feet first, then off
    this.sit = approach(this.sit, 0, dt * 2.6)
    if (this.sit > 0) return
    const from = this.spots[this.spot]
    let next = Math.floor(this.random() * (this.spots.length - 1))
    if (next >= this.spot && this.spot >= 0) next += 1
    this.spot = next
    if (from?.foot) this.leapTo({ ...from.foot, lift: 0 }, 'walk', from.edge)
    else this.mood = 'walk'
  }

  /** Where its feet are headed: a perch is walked up to at its foot */
  private get goal(): Pt {
    const spot = this.spots[this.spot]
    return spot.foot ?? spot
  }

  private walking(dt: number, step: Step) {
    const goal = this.goal
    const left = Math.hypot(goal.x - this.x, goal.z - this.z)
    if (left < ARRIVED) return this.arrive()
    // Stops under a hand, and waits for it to finish
    const want = this.purring > 0 ? 0 : Math.min(STROLL, Math.max(0.2, left * 2))
    this.speed = approach(this.speed, want, dt * 2.5)
    this.heading += clamp(angleDiff(Math.atan2(goal.x - this.x, goal.z - this.z), this.heading), -TURN * dt, TURN * dt)
    const reach = Math.min(this.speed * dt, left)
    const got = step(this, { x: this.x + Math.sin(this.heading) * reach, z: this.z + Math.cos(this.heading) * reach })
    const made = Math.hypot(got.x - this.x, got.z - this.z)
    this.x = got.x
    this.z = got.z
    this.stuck = reach > 1e-4 && made < reach * 0.3 ? this.stuck + dt : 0
    if (this.stuck < 1.2) return
    // Something in the way: as good a place to sit as any, for a little while
    this.stuck = 0
    this.spot = -1
    this.mood = 'sit'
    this.timer = 6 + this.random() * 8
  }

  private arrive() {
    const spot = this.spots[this.spot]
    this.speed = 0
    if (spot.foot) return this.leapTo({ x: spot.x, z: spot.z, lift: spot.up ?? 0 }, 'sit')
    this.mood = 'sit'
    this.timer = this.stay()
  }

  /** Thrown, not carried: up to a top a little over the higher end and down again, as fast as things fall */
  private leapTo(to: Pt & { lift: number }, then: CatMood, edge = 0) {
    const top = Math.max(this.lift, to.lift) + LEAP.over
    const [up, down] = [Math.sqrt((2 * (top - this.lift)) / FALLS), Math.sqrt((2 * (top - to.lift)) / FALLS)]
    this.jump = { from: { x: this.x, z: this.z, lift: this.lift }, to, t: 0, up, down, then, edge, out: 0 }
    this.mood = 'leap'
    this.speed = 0
  }

  private leaping(dt: number) {
    const jump = this.jump
    if (!jump) return
    const { from, to, up, down } = jump
    // It turns to face the way it is going and gathers itself before its feet leave the ground
    const bearing = Math.atan2(to.x - from.x, to.z - from.z)
    const off = angleDiff(bearing, this.heading)
    if (jump.t === 0 && jump.out === 0 && Math.abs(off) > 0.15) return void (this.heading += clamp(off, -TURN * dt, TURN * dt))
    if (from.lift > to.lift + LEAP.over) return this.comingDown(dt)
    if (jump.t === 0 && this.crouch < 1) return void (this.crouch = approach(this.crouch, 1, dt / LEAP.gather))
    jump.t = Math.min(up + down, jump.t + dt)
    const k = jump.t / (up + down)
    const since = jump.t - up
    this.x = from.x + (to.x - from.x) * k
    this.z = from.z + (to.z - from.z) * k
    this.lift = Math.max(from.lift, to.lift) + LEAP.over - (FALLS / 2) * since * since
    this.air = Math.min(1, 6 * k, 5 * (1 - k))
    // Legs out as it goes off, gathered again as it comes in
    this.crouch = k < 0.5 ? Math.max(0, 1 - 6 * k) : LEAP.lands * Math.max(0, 1 - 5 * (1 - k))
    const along = Math.hypot(to.x - from.x, to.z - from.z) / (up + down)
    this.pitch = clamp(Math.atan2(-FALLS * since, along), -0.8, 0.8) * this.air
    if (k < 1) return
    this.landed()
  }

  /** Down off a perch: to its edge on foot, then as catDrop.ts has it */
  private comingDown(dt: number) {
    const jump = this.jump
    if (!jump) return
    const { from, to } = jump
    const far = Math.hypot(to.x - from.x, to.z - from.z)
    const edge = Math.max(0, Math.min(jump.edge, far) - DROP.back)
    if (jump.out < edge) {
      this.speed = DROP.creep
      jump.out = Math.min(edge, jump.out + DROP.creep * dt)
    } else {
      this.speed = 0
      jump.t += dt
    }
    const at = dropAt(jump.t, from.lift - to.lift, edge, far, LEAP.lands, this.drop)
    const along = jump.t > 0 ? at.along : jump.out
    this.x = from.x + ((to.x - from.x) * along) / far
    this.z = from.z + ((to.z - from.z) * along) / far
    this.lift = to.lift + at.lift
    this.pitch = at.pitch
    this.air = at.air
    this.crouch = at.crouch
    this.onHind = true
    if (at.done) this.landed()
  }

  private landed() {
    const jump = this.jump
    if (!jump) return
    this.lift = jump.to.lift
    this.pitch = 0
    this.air = 0
    this.onHind = false
    this.jump = null
    this.mood = jump.then
    this.timer = this.stay()
  }

  /** The head follows whoever is about; a cat sat down looks up at somebody standing over it */
  private watch(visitor: Pt, dt: number) {
    const [dx, dz] = [visitor.x - this.x, visitor.z - this.z]
    const away = Math.hypot(dx, dz)
    const seen = away < SEEN && this.mood !== 'leap'
    const yaw = seen ? clamp(angleDiff(Math.atan2(dx, dz), this.heading), -NECK, NECK) : 0
    const pitch = seen ? clamp(Math.atan2(1.3 - this.lift, Math.max(away, 0.5)) - 0.1, -0.3, 0.7) : 0
    this.look.yaw = approach(this.look.yaw, yaw, dt * 3)
    this.look.pitch = approach(this.look.pitch, pitch, dt * 2)
  }

  /** The tip of the tail flicks every few seconds, more often with somebody close */
  private tail(visitor: Pt, dt: number) {
    this.flick = approach(this.flick, 0, dt * 1.6)
    this.twitch -= dt
    if (this.twitch > 0) return
    const near = Math.hypot(visitor.x - this.x, visitor.z - this.z) < 6
    this.twitch = (near ? 1.2 : 2.5) + this.random() * (near ? 2 : 5)
    this.flick = 1
  }
}

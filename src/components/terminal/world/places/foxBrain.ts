import { SEA_LEVEL, WORLD_RADIUS } from '../terrain'
import { inChurchyard } from './churchLayout'
import { atFoss } from './fossLayout'
import { atGeyser } from './geyserLayout'
import { cycleStep, gaitName } from './foxGait'

export type Pt = { x: number; z: number }

/** What the fox is told every frame about the world it lives in */
export type FoxWorld = { visitor: Pt; seated: boolean; ground: (x: number, z: number) => number; goal: Pt | null }

/** How well they know each other: it watches, then creeps closer, then stays */
export type Stage = 'wary' | 'curious' | 'friend'
export type Mood = 'watching' | 'curious' | 'companion' | 'leading' | 'resting' | 'hunting' | 'happy'
export type Act = 'move' | 'stand' | 'sit' | 'curl' | 'listen' | 'crouch' | 'leap' | 'dig' | 'shake' | 'pet'

/** Seconds of each step of a mousing leap, and what follows it */
const STEPS: Partial<Record<Act, [number, Act]>> = { listen: [2.6, 'crouch'], crouch: [0.65, 'leap'], leap: [0.8, 'dig'], dig: [1.5, 'shake'], shake: [1.0, 'stand'] }
const PET_SECONDS = 4.6
const LEAP = { reach: 1.15, height: 0.62 }
/** Metres: how near it watches from, and the band it keeps as a companion */
export const DISTANCE = { watch: 12, closest: 2, farthest: 5 } as const
/** Bearings to try, nearest to the wanted one first */
const TURNS = [0, 0.35, -0.35, 0.7, -0.7, 1.1, -1.1, 1.6, -1.6]
const SPEED = { creep: 0.8, walk: 1.2, trot: 3.3, fast: 4.8, gallop: 8.2 }

export const hyp = Math.hypot
const wrap = (a: number) => a - Math.PI * 2 * Math.round(a / (Math.PI * 2))
const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v))
const damp = (a: number, b: number, k: number, dt: number) => a + (b - a) * (1 - Math.exp(-k * dt))

/** Whether feet may go here: dry, with a little beach to spare, and not in the churchyard, whose wall it does not jump, nor on the waterfall's rock or inside the geyser's rope */
export const dry = (ground: FoxWorld['ground'], x: number, z: number) => ground(x, z) > SEA_LEVEL + 0.45 && hyp(x, z) < WORLD_RADIUS - 28 && !inChurchyard(x, z) && !atFoss(x, z) && !atGeyser(x, z)

/** Where it first sits: twelve paces ahead of a visitor on the doorstep, on dry ground */
export function startNear(visitor: Pt, ground: FoxWorld['ground']): Pt {
  for (let i = 0; i < 16; i++) {
    const a = 2.6 + (i % 2 ? 1 : -1) * Math.ceil(i / 2) * 0.4
    const [x, z] = [visitor.x - Math.sin(a) * DISTANCE.watch, visitor.z - Math.cos(a) * DISTANCE.watch]
    if (dry(ground, x, z)) return { x, z }
  }
  return { x: visitor.x, z: visitor.z }
}

export class FoxBrain {
  x: number
  z: number
  y = 0
  heading = 2.6 + Math.PI
  speed = 0
  /** Cycles of the legs, always growing */
  phase = 0
  stage: Stage = 'wary'
  act: Act = 'stand'
  actT = 0
  mood: Mood = 'watching'
  /** The head relative to the body: turn, nod, and a tilt of curiosity */
  look = { yaw: 0, pitch: 0, roll: 0 }
  /** Up in the air, and the nose's angle while there, in a leap */
  air = 0
  airPitch = 0
  /** Slope of the ground along its back */
  tilt = 0
  /** Counts snow bursts so that whoever draws them can tell a new one; `power` 0..1 */
  burst = { count: 0, x: 0, z: 0, power: 0 }
  /** Seconds since it was last touched or called */
  sinceTouch = 99
  /** Rises to 1 while it is delighted */
  joy = 0
  time = 0
  private wantSpeed = 0
  private wantHeading = 0
  private idleT = 0
  private petLeft = 0
  private callLeft = 0
  private mouseAt = 0
  private curiosity = 0
  private side = 1
  private sideAt = 12
  private tiltAt = 4
  private lookAround = 0
  private leap = { fromX: 0, fromZ: 0, toX: 0, toZ: 0 }
  private lead = { mode: 'go' as 'go' | 'wait', wait: 0, hop: null as Pt | null }
  private visitor = { x: NaN, z: NaN, speed: 0, vx: 0, vz: 0, still: 0 }

  constructor(start: Pt, private random: () => number = Math.random) {
    this.x = start.x
    this.z = start.z
    this.mouseAt = 20
  }

  get gait() {
    return gaitName(this.speed)
  }

  /** The visitor strokes it */
  pet() {
    this.petLeft = PET_SECONDS
    this.sinceTouch = 0
    if (this.stage !== 'friend') this.stage = 'friend'
    if (this.act !== 'pet') this.actT = 0
  }

  /** The visitor calls it: it comes at once, and is a friend from then on */
  call() {
    this.callLeft = 7
    this.sinceTouch = 0
    this.stage = 'friend'
    if (STEPS[this.act]) this.enter('stand')
  }

  update(dt: number, w: FoxWorld) {
    dt = Math.min(dt, 0.1)
    this.time += dt
    this.sinceTouch += dt
    this.joy = damp(this.joy, this.petLeft > 0 || this.callLeft > 0 ? 1 : 0, 3, dt)
    this.watch(dt, w.visitor)
    this.wantSpeed = 0
    if (!this.busy(dt, w)) this.think(dt, w)
    this.move(dt, w)
    this.gaze(dt, w)
  }

  private distance(p: Pt) {
    return hyp(p.x - this.x, p.z - this.z)
  }

  /** How the visitor moves: how fast, which way, and for how long they have stood still */
  private watch(dt: number, p: Pt) {
    const v = this.visitor
    if (Number.isNaN(v.x)) [v.x, v.z] = [p.x, p.z]
    const [dx, dz] = [p.x - v.x, p.z - v.z]
    // A jump of several metres is a door, not a walk
    const walked = hyp(dx, dz) > 4 ? 0 : hyp(dx, dz) / Math.max(dt, 1e-3)
    v.speed = damp(v.speed, walked, 6, dt)
    v.vx = damp(v.vx, walked ? dx / Math.max(dt, 1e-3) : 0, 3, dt)
    v.vz = damp(v.vz, walked ? dz / Math.max(dt, 1e-3) : 0, 3, dt)
    v.still = v.speed < 0.25 ? v.still + dt : 0
    ;[v.x, v.z] = [p.x, p.z]
  }

  /** Acts that run to the end once begun: the mousing leap, being stroked */
  private busy(dt: number, w: FoxWorld): boolean {
    if (this.petLeft > 0) {
      this.petLeft -= dt
      if (this.act !== 'pet') this.enter('pet')
      this.actT += dt
      return true
    }
    if (this.act === 'pet') this.enter('stand')
    const step = STEPS[this.act]
    if (!step) return false
    this.actT += dt
    // Somebody running about spoils the listening
    if (this.act === 'listen' && this.visitor.speed > 2.6) {
      this.enter('stand')
      return false
    }
    if (this.act === 'leap') this.fly(w)
    if (this.actT >= step[0]) this.enter(step[1])
    return true
  }

  private enter(act: Act) {
    this.act = act
    this.actT = 0
    if (act === 'crouch' || act === 'listen') this.speed = 0
    if (act === 'leap') this.beginLeap()
    if (act === 'dig') this.snow(1)
    if (act === 'shake') this.snow(0.35)
    if (act === 'stand') this.air = 0
  }

  private snow(power: number) {
    const b = this.burst
    ;[b.count, b.x, b.z, b.power] = [b.count + 1, this.x + Math.sin(this.heading) * 0.2, this.z + Math.cos(this.heading) * 0.2, power]
  }

  private beginLeap() {
    const l = this.leap
    ;[l.fromX, l.fromZ] = [this.x, this.z]
    ;[l.toX, l.toZ] = [this.x + Math.sin(this.heading) * LEAP.reach, this.z + Math.cos(this.heading) * LEAP.reach]
  }

  private fly(w: FoxWorld) {
    const [l, u] = [this.leap, clamp(this.actT / STEPS.leap![0], 0, 1)]
    const ok = dry(w.ground, l.toX, l.toZ)
    const k = ok ? u : 0
    this.x = l.fromX + (l.toX - l.fromX) * k
    this.z = l.fromZ + (l.toZ - l.fromZ) * k
    this.air = ok ? LEAP.height * 4 * u * (1 - u) : 0
    this.airPitch = 0.9 - 2.3 * u
  }

  private think(dt: number, w: FoxWorld) {
    const d = this.distance(w.visitor)
    if (this.stage === 'wary') this.beWary(dt, w, d)
    else if (this.stage === 'curious') this.beCurious(dt, w, d)
    else this.beFriend(dt, w, d)
    if (!STEPS[this.act]) this.rest(dt, w)
  }

  /** Sits and watches from afar; backs off if somebody comes close, keeps up if they leave */
  private beWary(dt: number, w: FoxWorld, d: number) {
    const v = this.visitor
    this.curiosity = v.still > 2 && d < 40 ? this.curiosity + dt : Math.max(0, this.curiosity - dt * 0.5)
    if (this.curiosity > 3) this.stage = 'curious'
    if (d < DISTANCE.watch - 3) this.go(this.x - (w.visitor.x - this.x) / d * 4, this.z - (w.visitor.z - this.z) / d * 4, SPEED.trot)
    else if (d > DISTANCE.watch + 8) this.go(w.visitor.x, w.visitor.z, d > 40 ? SPEED.gallop : SPEED.trot, DISTANCE.watch + 2)
  }

  /** Creeps closer, a few steps at a time, while the visitor stands still */
  private beCurious(dt: number, w: FoxWorld, d: number) {
    if (d < DISTANCE.farthest) {
      this.stage = 'friend'
      return
    }
    const creeping = this.visitor.still > 1.2 || w.seated
    // Takes a few steps, then stops to look, so it never seems to glide
    if (creeping && Math.sin(this.time * 1.7) > -0.3) this.go(w.visitor.x, w.visitor.z, SPEED.creep, DISTANCE.farthest - 0.5)
    if (d > 30) this.go(w.visitor.x, w.visitor.z, SPEED.gallop, 20)
  }

  /** Trots ahead or beside the visitor, 2 to 5 m off, and waits, listens and hunts when they stop */
  private beFriend(dt: number, w: FoxWorld, d: number) {
    if (this.time > this.sideAt) [this.side, this.sideAt] = [-this.side, this.time + 12 + this.random() * 14]
    if (this.callLeft > 0) return this.answer(dt, w, d)
    if (w.goal && d < 22 && this.leadTo(dt, w, d, w.goal)) return
    const v = this.visitor
    if (v.speed > 0.6) this.accompany(w, d)
    else this.stayNear(dt, w, d)
  }

  private answer(dt: number, w: FoxWorld, d: number) {
    this.callLeft -= dt
    if (d > 2.6) this.go(w.visitor.x, w.visitor.z, d > 9 ? SPEED.gallop : SPEED.fast, 2.4)
    else this.callLeft = Math.min(this.callLeft, 1.5)
  }

  /** Ahead and to one side of somebody on the move, and fast enough to catch up when left behind */
  private accompany(w: FoxWorld, d: number) {
    const v = this.visitor
    const [ux, uz] = [v.vx / Math.max(v.speed, 0.1), v.vz / Math.max(v.speed, 0.1)]
    const [tx, tz] = [w.visitor.x + ux * 3.4 - uz * 1.7 * this.side, w.visitor.z + uz * 3.4 + ux * 1.7 * this.side]
    const error = hyp(tx - this.x, tz - this.z)
    const cap = d > DISTANCE.farthest + 0.8 ? SPEED.gallop : SPEED.fast
    this.go(tx, tz, clamp(0.85 * v.speed + 1.5 * error, 0, cap), 0.5)
  }

  private stayNear(dt: number, w: FoxWorld, d: number) {
    const seated = w.seated
    const want = seated ? 2.4 : 3.6
    if (d > (seated ? 3.6 : DISTANCE.farthest + 0.4)) this.go(w.visitor.x, w.visitor.z, d > 12 ? SPEED.gallop : SPEED.trot, want)
    else if (d < DISTANCE.closest - 0.3) {
      // Too close for comfort: steps away to one side
      const [ax, az] = [(this.x - w.visitor.x) / Math.max(d, 0.1), (this.z - w.visitor.z) / Math.max(d, 0.1)]
      this.go(this.x + ax * 1.5 - az * this.side, this.z + az * 1.5 + ax * this.side, SPEED.walk)
    } else this.maybeHunt(dt, w, d)
  }

  private maybeHunt(dt: number, w: FoxWorld, d: number) {
    if (this.time < this.mouseAt || this.visitor.speed > 1.2 || d > 6.5) return
    if (this.random() > dt * 0.18 || !dry(w.ground, this.x + Math.sin(this.heading) * 1.4, this.z + Math.cos(this.heading) * 1.4)) return
    this.mouseAt = this.time + 30 + this.random() * 30
    this.enter('listen')
  }

  /** Trots a few metres towards the goal, looks back, and waits until the visitor has caught up; false once there */
  private leadTo(dt: number, w: FoxWorld, d: number, goal: Pt): boolean {
    const l = this.lead
    if (hyp(w.visitor.x - goal.x, w.visitor.z - goal.z) < 4.5 || hyp(this.x - goal.x, this.z - goal.z) < 2.2) return false
    if (l.mode === 'go') {
      const hop = (l.hop ??= this.pickHop(goal))
      this.go(hop.x, hop.z, SPEED.trot, 0.4)
      if (hyp(hop.x - this.x, hop.z - this.z) < 0.7 || d > 14) [l.mode, l.wait] = ['wait', 0]
    } else {
      l.wait += dt
      if (d < 5.5 || l.wait > 9) [l.mode, l.hop] = ['go', null]
    }
    return true
  }

  private pickHop(goal: Pt): Pt {
    const d = hyp(goal.x - this.x, goal.z - this.z)
    const hop = Math.min(d, 6 + this.random() * 5)
    return { x: this.x + ((goal.x - this.x) / d) * hop, z: this.z + ((goal.z - this.z) / d) * hop }
  }

  /** Aims to be at (x, z) at this speed, stopping `stop` metres short of it */
  private go(x: number, z: number, speed: number, stop = 0.4) {
    const d = hyp(x - this.x, z - this.z)
    if (d <= stop) return
    this.wantHeading = Math.atan2(x - this.x, z - this.z)
    this.wantSpeed = Math.min(speed, 0.6 + (d - stop) * 3)
    this.idleT = 0
  }

  /** Stands, then sits, then curls up, the longer there is nothing to do */
  private rest(dt: number, w: FoxWorld) {
    if (this.wantSpeed > 0 || this.speed > 0.3) {
      this.act = 'move'
      this.idleT = 0
      return
    }
    this.idleT += dt
    const sitAfter = this.stage === 'friend' ? 5 : 2.5
    const curlAfter = this.stage !== 'friend' ? Infinity : w.seated ? 8 : 26
    this.act = this.idleT > curlAfter ? 'curl' : this.idleT > sitAfter ? 'sit' : 'stand'
    this.wantHeading = this.act === 'curl' ? this.heading : this.faceVisitor(w.visitor)
  }

  /** Turns on the spot only when the visitor is well behind it */
  private faceVisitor(p: Pt) {
    const to = Math.atan2(p.x - this.x, p.z - this.z)
    return Math.abs(wrap(to - this.heading)) > 0.9 ? to : this.heading
  }

  /** Steers round water, turns, speeds up, and steps */
  private move(dt: number, w: FoxWorld) {
    const walking = this.wantSpeed > 0
    if (this.act === 'leap') return void this.land(w, dt)
    if (walking || this.act === 'stand' || this.act === 'sit') {
      const rate = walking ? 6 - Math.min(this.speed, 8) * 0.45 : 2
      const target = walking ? this.clear(w, this.wantHeading) : this.wantHeading
      this.heading += clamp(wrap(target - this.heading), -rate * dt, rate * dt)
    }
    const slow = walking ? clamp(1.25 - Math.abs(wrap(this.wantHeading - this.heading)) * 0.9, 0.15, 1) : 0
    const want = this.act === 'pet' || STEPS[this.act] ? 0 : this.wantSpeed * slow
    this.speed = want > this.speed ? Math.min(want, this.speed + 7 * dt) : Math.max(want, this.speed - 9 * dt)
    if (this.speed < 0.05) this.speed = 0
    const [nx, nz] = [this.x + Math.sin(this.heading) * this.speed * dt, this.z + Math.cos(this.heading) * this.speed * dt]
    if (dry(w.ground, nx, nz)) [this.x, this.z] = [nx, nz]
    else this.speed = 0
    this.phase += cycleStep(this.speed, this.speed * dt)
    this.land(w, dt)
  }

  /** The nearest way to the wanted heading that has dry ground ahead */
  private clear(w: FoxWorld, want: number): number {
    const reach = Math.max(1.4, this.speed * 0.55)
    for (const turn of TURNS) {
      const h = want + turn
      if (dry(w.ground, this.x + Math.sin(h) * reach, this.z + Math.cos(h) * reach) && dry(w.ground, this.x + Math.sin(h) * reach * 0.5, this.z + Math.cos(h) * reach * 0.5)) return h
    }
    return this.heading
  }

  private land(w: FoxWorld, dt: number) {
    this.y = w.ground(this.x, this.z)
    const [fx, fz] = [Math.sin(this.heading) * 0.3, Math.cos(this.heading) * 0.3]
    this.tilt = damp(this.tilt, Math.atan2(w.ground(this.x + fx, this.z + fz) - w.ground(this.x - fx, this.z - fz), 0.6), 8, dt)
    if (this.act !== 'leap' && this.act !== 'dig') this.air = 0
  }

  /** Where the head points: at the visitor when there is time, ahead when running, down the leap when hunting */
  private gaze(dt: number, w: FoxWorld) {
    const d = Math.max(this.distance(w.visitor), 0.5)
    const to = wrap(Math.atan2(w.visitor.x - this.x, w.visitor.z - this.z) - this.heading)
    const free = this.speed < 2.5 ? 1 : this.speed < 5 ? 0.35 : 0
    if (this.time > this.lookAround) this.lookAround = this.time + 3 + this.random() * 5
    if (this.time > this.tiltAt) this.tiltAt = this.time + 2 + this.random() * 4
    const hunting = this.act === 'listen' || this.act === 'crouch'
    const yaw = hunting ? 0 : this.act === 'curl' ? 0.2 : clamp(to, -1.25, 1.25) * free
    const pitch = hunting ? -0.45 : clamp(Math.atan2(1.3, d) * 0.9 - 0.15, 0, 0.55) * free
    const wary = this.stage !== 'friend' && this.act === 'sit'
    const roll = hunting ? 0.35 : wary ? 0.28 * Math.sin(this.time * 0.9) : this.joy * 0.12
    this.look.yaw = damp(this.look.yaw, yaw, 7, dt)
    this.look.pitch = damp(this.look.pitch, pitch, 6, dt)
    this.look.roll = damp(this.look.roll, roll, 4, dt)
    this.mood = this.moodNow()
  }

  private moodNow(): Mood {
    if (this.petLeft > 0 || this.callLeft > 0) return 'happy'
    if (STEPS[this.act]) return 'hunting'
    if (this.act === 'sit' || this.act === 'curl') return this.stage === 'friend' ? 'resting' : 'watching'
    if (this.stage === 'friend') return this.lead.mode === 'wait' || (this.lead.hop !== null && this.speed > 0.3) ? 'leading' : 'companion'
    return this.stage === 'wary' ? 'watching' : 'curious'
  }
}

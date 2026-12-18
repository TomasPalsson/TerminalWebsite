import { seededRandom } from '../../random'
import { BERTHS, SKERRY, afloat, edgeFrom, rockAt, type Berth, type Lie } from './sealsLayout'

/**
 * What the seals do, with no graphics in it. Hauled out they breathe, watch whoever is about, yawn and scratch;
 * when somebody comes too near or a snowball lands they shuffle to the edge one after another and slide in, come up
 * further out to watch with only their heads showing, and haul out again when it has been quiet for a while.
 * Feed it `step(dt, eye)`; read `seals`; drain `events`.
 */

/** Nearer the middle of the skerry than this and they go; further than CALM for QUIET seconds and they come back */
export const FLEE = 11.5
export const CALM = 13
export const QUIET = 18

export type Mode = 'rest' | 'shuffle' | 'slide' | 'under' | 'bob' | 'dip' | 'home' | 'haul'
type Fidget = 'yawn' | 'scratch' | 'look' | 'stretch'

export type Seal = {
  berth: Berth
  mode: Mode
  /** Seconds in this mode */
  t: number
  x: number
  z: number
  /** Belly above the sea */
  y: number
  yaw: number
  /** Nose up */
  pitch: number
  /** Over on its side */
  roll: number
  /** Head and neck raised, head turned, hind flippers raised, fore flipper waving: what the shader bends */
  lift: number
  turn: number
  tail: number
  flip: number
  breath: number
  /** Seconds until it makes for the water; Infinity while it means to stay */
  leaveIn: number
  goal: [number, number]
  fidget: Fidget | null
  fidgetFor: number
  nextFidget: number
  glance: number
  stroke: number
}

export type SealEvent = { kind: 'splash' | 'surface' | 'grunt' | 'bark' | 'yawn'; x: number; z: number; seal: number }

/** Head, hind flippers and roll each way of lying comes to rest in, and with the head up to watch */
const POSES: Record<Lie, { lift: number; tail: number; roll: number; wary: number }> = {
  watch: { lift: 0.28, tail: 0.1, roll: 0, wary: 0.4 },
  banana: { lift: 0.25, tail: 0.42, roll: 0, wary: 0.34 },
  flat: { lift: -0.52, tail: -0.05, roll: 0, wary: 0.12 },
  side: { lift: -0.3, tail: 0.1, roll: 1.2, wary: 0.2 },
}

/** Upright in the water with the head out: how steep, and how far along the body the waterline is */
const BOTTLE = 1.12
const NECK = 0.34
const UNDER = -0.95
const SWIM = 2.2
const CRAWL = 0.75
/** Radians a second a seal on the rock heaves itself round */
const TURN = 2.2

const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a))
const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v))
const towards = (from: number, to: number, k: number) => from + (to - from) * Math.min(1, k)

/** How high a body lying on the rock has to be carried for its roll: on its side it rests on its flank, not its belly */
export function rest(size: number, roll: number): number {
  const [belly, flank] = [0.2 * size, 0.17 * size]
  return Math.hypot(belly * Math.cos(roll), flank * Math.sin(roll)) - belly * Math.cos(roll)
}

/** Which way the rock leans under a body lying this way: its nose-up angle */
function lean(x: number, z: number, yaw: number): number {
  const [dx, dz] = [Math.sin(yaw) * 0.4, Math.cos(yaw) * 0.4]
  return Math.atan2(Math.max(rockAt(x + dx, z + dz), 0) - Math.max(rockAt(x - dx, z - dz), 0), 0.8)
}

/**
 * How high the rock carries a body lying this way, never lower than `floor`: on its middle where the rock is humped,
 * and across its chest and hips where it lies over a step, so that it does not drop into every ledge it crawls over
 */
export function bed(x: number, z: number, yaw: number, floor: number): number {
  const [dx, dz] = [Math.sin(yaw) * 0.4, Math.cos(yaw) * 0.4]
  const at = (px: number, pz: number) => Math.max(rockAt(px, pz), floor)
  return Math.max(at(x, z), (at(x + dx, z + dz) + at(x - dx, z - dz)) / 2)
}

/** A seal that is still showing sinks where it is; only once it is under does it go anywhere */
const SUNK = -0.85

export class Colony {
  readonly seals: Seal[]
  readonly events: SealEvent[] = []
  time = 0
  /** Seconds since anybody was near */
  private calm = 0
  private nextHome = 0
  /** When the last one went over the edge */
  private lastIn = -9
  private nextGrunt: number
  private random: () => number
  private eye = { x: 0, z: 0 }

  constructor(seed = 3, berths: Berth[] = BERTHS) {
    this.random = seededRandom(seed)
    this.nextGrunt = 6 + this.random() * 10
    this.seals = berths.map((berth) => this.settle(berth))
  }

  private settle(berth: Berth): Seal {
    const pose = POSES[berth.lie]
    const y = rockAt(berth.x, berth.z)
    return {
      berth, mode: 'rest', t: 0, x: berth.x, z: berth.z, y, yaw: berth.yaw, pitch: lean(berth.x, berth.z, berth.yaw), roll: pose.roll,
      lift: pose.lift, turn: 0, tail: pose.tail, flip: 0, breath: this.random() * 6, leaveIn: Infinity, goal: [berth.x, berth.z],
      fidget: null, fidgetFor: 0, nextFidget: 3 + this.random() * 12, glance: 0, stroke: this.random() * 6,
    }
  }

  /** How many are out of the water */
  get hauled(): number {
    return this.seals.filter((s) => s.mode === 'rest' || s.mode === 'shuffle' || s.mode === 'haul').length
  }

  /** A fright from somewhere: a snowball among them. They go, and stay away longer than for somebody walking up. */
  startle() {
    this.alarm()
    this.calm = -12
  }

  step(dt: number, eye: { x: number; z: number }) {
    this.eye = eye
    let left = clamp(dt, 0, 5)
    while (left > 1e-6) {
      const h = Math.min(left, 0.05)
      this.tick(h)
      left -= h
    }
  }

  private emit(kind: SealEvent['kind'], s: Seal) {
    this.events.push({ kind, x: s.x, z: s.z, seal: this.seals.indexOf(s) })
  }

  private begin(s: Seal, mode: Mode) {
    s.mode = mode
    s.t = 0
    s.fidget = null
  }

  /** Everybody on the rock makes for the water, the most watchful first and the others a moment after each other */
  private alarm() {
    const staying = this.seals.filter((s) => (s.mode === 'rest' || s.mode === 'haul') && s.leaveIn === Infinity)
    if (staying.length === this.seals.length) this.emit('bark', staying[0])
    staying.sort((a, b) => b.berth.nerve - a.berth.nerve).forEach((s, i) => {
      // Timed by when each should reach the water, so one with a long way to go starts sooner
      const edge = edgeFrom(s.x, s.z)
      s.leaveIn = Math.max(0.3, 1.5 + i * 1.1 + this.random() * 0.3 - Math.hypot(edge.x - s.x, edge.z - s.z) / CRAWL)
    })
    for (const s of this.seals) if (s.mode === 'home') this.surfaceSomewhere(s)
    this.calm = Math.min(this.calm, 0)
  }

  private tick(h: number) {
    this.time += h
    const near = Math.hypot(this.eye.x - SKERRY.x, this.eye.z - SKERRY.z)
    if (near < FLEE) this.alarm()
    else if (near > CALM) this.calm += h
    this.callHome(h)
    this.grunt(h)
    for (const s of this.seals) {
      s.t += h
      s.breath += h * (s.mode === 'rest' ? 1.25 : 2.4)
      this.act(s, h)
    }
  }

  /** When it has been quiet long enough they come back one at a time */
  private callHome(h: number) {
    this.nextHome -= h
    if (this.calm < QUIET || this.nextHome > 0) return
    const out = this.seals.find((s) => s.mode === 'bob' && s.t > 2)
    if (!out) return
    this.nextHome = 3.5 + this.random() * 4
    const edge = edgeFrom(out.berth.x, out.berth.z)
    out.goal = [edge.x + Math.sin(edge.yaw) * 1.3, edge.z + Math.cos(edge.yaw) * 1.3]
    this.begin(out, 'home')
  }

  private grunt(h: number) {
    this.nextGrunt -= h
    if (this.nextGrunt > 0) return
    this.nextGrunt = 9 + this.random() * 22
    const resting = this.seals.filter((s) => s.mode === 'rest')
    if (resting.length) this.emit('grunt', resting[Math.floor(this.random() * resting.length)])
  }

  private act(s: Seal, h: number) {
    switch (s.mode) {
      case 'rest': return this.lie(s, h)
      case 'shuffle': return this.shuffle(s, h)
      case 'slide': return this.slide(s, h)
      case 'under':
      case 'home': return this.swim(s, h)
      case 'bob': return this.bob(s, h)
      case 'dip': return this.dip(s, h)
      default: return this.haul(s, h)
    }
  }

  /** Lying on the rock: the pose it likes, the head following whoever is near, now and then a yawn or a scratch */
  private lie(s: Seal, h: number) {
    const pose = POSES[s.berth.lie]
    const far = Math.hypot(this.eye.x - s.x, this.eye.z - s.z)
    const wary = far < s.berth.nerve || s.leaveIn < Infinity
    let [lift, turn, tail, flip] = [wary ? pose.wary : pose.lift, s.glance, pose.tail, 0]
    if (wary) turn = clamp(wrap(Math.atan2(this.eye.x - s.x, this.eye.z - s.z) - s.yaw), -1.25, 1.25)
    this.fidgeting(s, h, wary)
    const k = s.fidget ? Math.sin((Math.PI * s.t) / s.fidgetFor) : 0
    if (s.fidget === 'yawn') lift += 0.25 * k
    if (s.fidget === 'stretch') [lift, tail] = [lift + 0.2 * k, tail + 0.3 * k]
    if (s.fidget === 'look') lift = Math.max(lift, 0.35 * k)
    if (s.fidget === 'scratch') flip = k * (0.55 + 0.45 * Math.sin(s.t * 11))
    s.lift = towards(s.lift, lift, h * 2.4)
    s.turn = towards(s.turn, turn, h * 2.2)
    s.tail = towards(s.tail, tail, h * 2)
    s.flip = towards(s.flip, flip, h * 14)
    s.roll = towards(s.roll, s.leaveIn < Infinity ? 0 : pose.roll, h * 2.5)
    s.yaw += wrap(s.berth.yaw - s.yaw) * Math.min(1, h * 1.5)
    s.x = towards(s.x, s.berth.x, h * 1.5)
    s.z = towards(s.z, s.berth.z, h * 1.5)
    s.pitch = towards(s.pitch, lean(s.x, s.z, s.yaw), h * 3)
    s.y = towards(s.y, rockAt(s.x, s.z), h * 5)
    s.leaveIn -= h
    if (s.leaveIn <= 0) this.leave(s)
  }

  private fidgeting(s: Seal, h: number, wary: boolean) {
    if (s.fidget) {
      if (s.t > s.fidgetFor) s.fidget = null
      return
    }
    s.nextFidget -= h
    if (s.nextFidget > 0 || s.leaveIn < Infinity) return
    s.nextFidget = 7 + this.random() * 16
    const r = this.random()
    const lie = s.berth.lie
    s.fidget = lie === 'side' ? (r < 0.75 ? 'scratch' : 'yawn') : lie === 'flat' && !wary ? (r < 0.7 ? 'look' : 'yawn') : r < 0.4 ? 'yawn' : r < 0.7 ? 'stretch' : 'look'
    s.fidgetFor = s.fidget === 'scratch' ? 3.4 : 2.8
    s.t = 0
    s.glance = s.fidget === 'look' ? (this.random() - 0.5) * 1.8 : 0
    if (s.fidget === 'yawn') this.emit('yawn', s)
  }

  private leave(s: Seal) {
    const edge = edgeFrom(s.x, s.z)
    s.goal = [edge.x, edge.z]
    s.leaveIn = Infinity
    this.begin(s, 'shuffle')
  }

  /** The caterpillar gait of a seal on land: chest forward, then the hind end drawn up after it */
  private gallop(s: Seal, h: number, speed: number, [gx, gz]: [number, number]) {
    const want = Math.atan2(gx - s.x, gz - s.z)
    const off = wrap(want - s.yaw)
    s.yaw += clamp(off, -TURN * h, TURN * h)
    s.stroke += h * 9
    const push = Math.abs(off) < 0.7 ? 0.35 + 0.65 * Math.max(0, Math.sin(s.stroke)) : 0.1
    s.x += Math.sin(s.yaw) * speed * push * h
    s.z += Math.cos(s.yaw) * speed * push * h
    s.lift = towards(s.lift, 0.25 + 0.3 * Math.sin(s.stroke), h * 10)
    s.tail = towards(s.tail, 0.2 - 0.3 * Math.sin(s.stroke), h * 10)
    s.turn = towards(s.turn, 0, h * 4)
    s.flip = towards(s.flip, 0, h * 6)
    s.roll = towards(s.roll, 0, h * 4)
  }

  private shuffle(s: Seal, h: number) {
    const there = Math.hypot(s.goal[0] - s.x, s.goal[1] - s.z) < 0.3 || s.t > 9
    // At the edge it waits its turn: never two into the water at once
    if (!there) this.gallop(s, h, CRAWL * 1.6, s.goal)
    s.y = towards(s.y, bed(s.x, s.z, s.yaw, 0) + 0.03 * Math.max(0, Math.sin(s.stroke)), h * 8)
    s.pitch = towards(s.pitch, lean(s.x, s.z, s.yaw), h * 5)
    if (!there || this.time - this.lastIn < 0.6) return
    this.lastIn = this.time
    this.emit('splash', s)
    this.begin(s, 'slide')
  }

  /** Over the edge, nose first */
  private slide(s: Seal, h: number) {
    const u = Math.min(1, s.t / 0.9)
    s.x += Math.sin(s.yaw) * 1.7 * h
    s.z += Math.cos(s.yaw) * 1.7 * h
    s.pitch = towards(s.pitch, -0.7, h * 7)
    s.y = towards(s.y, UNDER, h * (2.5 + 5 * u))
    s.lift = towards(s.lift, -0.1, h * 4)
    s.tail = towards(s.tail, 0.3, h * 4)
    if (u >= 1) this.surfaceSomewhere(s)
  }

  /** Picks water away from whoever frightened it, each seal to its own side, and swims there out of sight */
  private surfaceSomewhere(s: Seal) {
    const i = this.seals.indexOf(s)
    const away = Math.atan2(SKERRY.x - this.eye.x, SKERRY.z - this.eye.z) + (i - (this.seals.length - 1) / 2) * 0.9 + (this.random() - 0.5) * 0.3
    const far = 7 + this.random() * 3.5
    s.goal = [SKERRY.x, SKERRY.z - far]
    for (let k = 0; k < 13; k++) {
      // Fans out to either side until there is water under it
      const a = away + (k % 2 ? 1 : -1) * Math.ceil(k / 2) * 0.45
      const [x, z] = [SKERRY.x + Math.sin(a) * far, SKERRY.z + Math.cos(a) * far]
      if (!afloat(x, z)) continue
      s.goal = [x, z]
      break
    }
    this.begin(s, 'under')
  }

  private swim(s: Seal, h: number) {
    const [dx, dz] = [s.goal[0] - s.x, s.goal[1] - s.z]
    const left = Math.hypot(dx, dz)
    s.yaw += wrap(Math.atan2(dx, dz) - s.yaw) * Math.min(1, h * 4)
    const go = Math.min(left, SWIM * h * clamp((SUNK + 0.25 - s.y) / 0.25, 0, 1))
    s.x += (dx / (left || 1)) * go
    s.z += (dz / (left || 1)) * go
    s.y = towards(s.y, UNDER, h * 4)
    s.pitch = towards(s.pitch, 0, h * 3)
    s.roll = towards(s.roll, 0, h * 3)
    if (left > 0.05) return
    if (s.mode === 'home') {
      this.emit('splash', s)
      return this.begin(s, 'haul')
    }
    this.emit('surface', s)
    this.begin(s, 'bob')
  }

  /** Upright in the water, only the head out, turned to whoever is on the shore */
  private bob(s: Seal, h: number) {
    const size = s.berth.size
    s.yaw += wrap(Math.atan2(this.eye.x - s.x, this.eye.z - s.z) - s.yaw) * Math.min(1, h * 1.6)
    s.pitch = towards(s.pitch, BOTTLE, h * 4)
    const up = -Math.sin(BOTTLE) * NECK * size - 0.2 * size * Math.cos(BOTTLE)
    s.y = towards(s.y, up + 0.03 * Math.sin(s.breath * 0.9) + 0.05 * Math.exp(-s.t * 1.5), h * 5)
    s.lift = towards(s.lift, -0.8, h * 4)
    s.turn = towards(s.turn, 0.25 * Math.sin(s.breath * 0.35), h * 2)
    s.tail = towards(s.tail, 0, h * 3)
    if (s.t > 7 + s.berth.nerve * 0.3 + 3 * Math.sin(s.stroke)) this.begin(s, 'dip')
  }

  /** Sinks away and comes up again a little way off */
  private dip(s: Seal, h: number) {
    s.y = towards(s.y, UNDER, h * 2.5)
    s.pitch = towards(s.pitch, 0.5, h * 2)
    if (s.t < 1.3) return
    s.stroke += 1.7
    for (let k = 0; k < 8; k++) {
      const a = this.random() * Math.PI * 2
      const [x, z] = [s.x + Math.sin(a) * 3, s.z + Math.cos(a) * 3]
      if (!afloat(x, z) || Math.hypot(x - this.eye.x, z - this.eye.z) < FLEE) continue
      s.goal = [x, z]
      break
    }
    this.begin(s, 'under')
  }

  /** Up out of the water and back to its own place */
  private haul(s: Seal, h: number) {
    this.gallop(s, h, CRAWL, [s.berth.x, s.berth.z])
    const rock = rockAt(s.x, s.z)
    s.y = towards(s.y, bed(s.x, s.z, s.yaw, -0.5), h * 5)
    s.pitch = towards(s.pitch, rock < 0.1 ? 0.35 : lean(s.x, s.z, s.yaw), h * 4)
    if (s.leaveIn < Infinity && (s.leaveIn -= h) <= 0) return rock > 0.05 ? this.leave(s) : this.surfaceSomewhere(s)
    if (Math.hypot(s.berth.x - s.x, s.berth.z - s.z) > 0.25 && s.t < 14) return
    s.nextFidget = 4 + this.random() * 8
    this.begin(s, 'rest')
  }
}

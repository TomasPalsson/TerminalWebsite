import { seededRandom } from '../../random'

/** The deep water the whale lives in */
export const BOX = { x0: -25, x1: 40, z0: -105, z1: -75 } as const

/** Half the body: nose to centre, and centre to flukes */
export const HALF = 6.5

export type Phase = 'deep' | 'surface' | 'fluke' | 'approach' | 'air' | 'plunge'

/** y is relative to the sea; pitch is nose up; yaw 0 faces +z */
export type Pose = { x: number; y: number; z: number; yaw: number; pitch: number; roll: number; bend: number; flip: number; arch: number }

export type WhaleEvent = {
  kind: 'blow' | 'exit' | 'apex' | 'splash' | 'tailUp' | 'tailIn' | 'song'
  x: number
  y: number
  z: number
  yaw: number
}

const BREATH = 8.5
const FLUKE_DIVE = 9
const APPROACH = 2.3
const PLUNGE = 1.8
const BLEND = 1.2
/** From the start of the approach to the nose breaking the water */
export const LEAD = 2.4
const GRAVITY = 7
const LAUNCH_Y = -6.5
const APEX_Y = 2.8
const LAUNCH_SPEED = Math.sqrt(2 * GRAVITY * (APEX_Y - LAUNCH_Y))
const AIR_TIME = (2 * LAUNCH_SPEED) / GRAVITY
const CRUISE = 4.2
const TURN = 0.35

const ss = (lo: number, hi: number, v: number) => {
  const t = Math.min(1, Math.max(0, (v - lo) / (hi - lo)))
  return t * t * (3 - 2 * t)
}
const mix = (a: number, b: number, k: number) => a + (b - a) * k
const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a))
const clampTo = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v))

/** A point on the body's axis, `along` metres from the centre and `up` above it, ignoring roll */
export function axisPoint(p: Pose, along: number, up: number): [number, number, number] {
  const [c, s] = [Math.cos(p.pitch), Math.sin(p.pitch)]
  const reach = along * c - up * s
  return [p.x + Math.sin(p.yaw) * reach, p.y + along * s + up * c, p.z + Math.cos(p.yaw) * reach]
}

type Shape = Pick<Pose, 'y' | 'pitch' | 'roll' | 'bend' | 'flip' | 'arch'>

/**
 * What the whale does, with no graphics in it: long dives, breaths at the surface, flukes up, and about every
 * 70 s a breach. Feed it `step(dt, canSee)`; read `pose`; drain `events`.
 */
export class WhaleSchedule {
  readonly pose: Pose = { x: -6, y: -2.4, z: -86, yaw: Math.PI / 2, pitch: 0, roll: 0, bend: 0.2, flip: 0, arch: 0 }
  readonly events: WhaleEvent[] = []
  time = 0
  phase: Phase = 'surface'
  /** Seconds the visitor has been able to see the water without a break */
  private seeing = 0
  private t = 0
  private d = 3 * BREATH
  private random: () => number
  private nextBreach: number
  private nextSong: number
  private queued = false
  private launchYaw = 0
  private waypoint: [number, number] = [20, -90]
  private aimAge = 0
  private tilt = 0.2
  /** The first breath is already under way when the world opens, so the first blow is seen at once */
  private breathOff = 3.4
  private speed = 1
  private from: Shape = { y: -2.4, pitch: 0, roll: 0, bend: 0.2, flip: 0, arch: 0 }
  private blend = BLEND
  private marks = { exit: false, apex: false, splash: false, tailUp: false, blow: -1, tailY: -9, noseY: -9 }

  constructor(seed = 11) {
    this.random = seededRandom(seed)
    this.nextBreach = 27 + this.random() * 3
    this.nextSong = 28 + this.random() * 20
    this.tilt = (this.random() - 0.5) * 0.6
  }

  /** The highest point of the body above the sea: when it is below zero nothing can be seen */
  get topY(): number {
    const p = this.pose
    return Math.max(p.y + 1.9, axisPoint(p, HALF, 0)[1], axisPoint(p, -HALF, 0)[1])
  }

  /** Somebody called: answer with a breach as soon as it can be done gracefully */
  call() {
    if (this.phase === 'approach' || this.phase === 'air') return
    if (this.phase === 'plunge') this.queued = true
    else this.begin('approach')
  }

  step(dt: number, canSee: boolean) {
    let left = Math.min(Math.max(dt, 0), 12)
    while (left > 1e-6) {
      const h = Math.min(left, 0.1)
      this.tick(h, canSee)
      left -= h
    }
  }

  private tick(h: number, canSee: boolean) {
    this.time += h
    this.t += h
    this.blend += h
    this.seeing = canSee ? this.seeing + h : 0
    this.maybeBreach()
    if (this.t >= this.d) this.finish()
    this.move(h)
    this.shape()
    this.watch()
  }

  private maybeBreach() {
    const free = this.phase === 'deep' || this.phase === 'surface' || this.phase === 'fluke'
    if (!free || this.time < this.nextBreach - LEAD) return
    // Waits for somebody to look, but not for ever: the boom is heard even from the cabin
    if (this.seeing > 0.4 || this.time > this.nextBreach + 40) this.begin('approach')
  }

  private emit(kind: WhaleEvent['kind'], at: [number, number, number]) {
    this.events.push({ kind, x: at[0], y: at[1], z: at[2], yaw: this.pose.yaw })
  }

  private begin(phase: Phase) {
    const p = this.pose
    this.from = { y: p.y, pitch: p.pitch, roll: p.roll, bend: p.bend, flip: p.flip, arch: p.arch }
    this.blend = phase === 'approach' || phase === 'air' || phase === 'plunge' ? BLEND : 0
    this.phase = phase
    this.t = 0
    this.queued = false
    this.breathOff = 0
    this.marks = { exit: false, apex: false, splash: false, tailUp: false, blow: -1, tailY: this.marks.tailY, noseY: this.marks.noseY }
    this.d = this.durationOf(phase)
    if (phase === 'approach') this.aimLaunch()
    if (phase === 'deep' && this.time > this.nextSong) {
      this.emit('song', [p.x, p.y, p.z])
      this.nextSong = this.time + 55 + this.random() * 55
    }
  }

  private durationOf(phase: Phase): number {
    const r = this.random()
    switch (phase) {
      case 'deep': return 14 + r * 11
      case 'surface': return (3 + Math.floor(r * 3)) * BREATH
      case 'fluke': return FLUKE_DIVE
      case 'approach': return APPROACH
      case 'air': return AIR_TIME
      default: return PLUNGE
    }
  }

  /** Points the launch along the water, and back inside the box if it would carry out of it */
  private aimLaunch() {
    const p = this.pose
    this.nextBreach = this.time + LEAD + 70 + (this.random() - 0.5) * 8
    const [ex, ez] = [p.x + Math.sin(p.yaw) * 18, p.z + Math.cos(p.yaw) * 18]
    const outside = ex < BOX.x0 + 3 || ex > BOX.x1 - 3 || ez < BOX.z0 + 3 || ez > BOX.z1 - 3
    this.launchYaw = outside ? Math.atan2((BOX.x0 + BOX.x1) / 2 - p.x, (BOX.z0 + BOX.z1) / 2 - p.z) : p.yaw
  }

  private finish() {
    const next: Record<Phase, Phase> = { deep: 'surface', surface: 'fluke', fluke: 'deep', approach: 'air', air: 'plunge', plunge: 'deep' }
    this.begin(this.phase === 'plunge' && this.queued ? 'approach' : next[this.phase])
  }

  /** Swims along the heading, turning slowly towards somewhere new inside the box */
  private move(h: number) {
    const p = this.pose
    const u = this.t / this.d
    const speeds: Record<Phase, number> = { deep: 3, surface: 1, fluke: 0.4, approach: mix(2, CRUISE, ss(0, 1, u)), air: CRUISE, plunge: 2.5 }
    this.speed = speeds[this.phase]
    if (this.phase === 'approach') p.yaw += wrap(this.launchYaw - p.yaw) * Math.min(1, h * 2.5)
    else if (this.phase !== 'air' && this.phase !== 'plunge') this.steer(h)
    p.x = clampTo(p.x + Math.sin(p.yaw) * this.speed * h, BOX.x0, BOX.x1)
    p.z = clampTo(p.z + Math.cos(p.yaw) * this.speed * h, BOX.z0, BOX.z1)
  }

  private steer(h: number) {
    const p = this.pose
    this.aimAge += h
    const [wx, wz] = this.waypoint
    if (this.aimAge > 30 || Math.hypot(wx - p.x, wz - p.z) < 6) {
      this.aimAge = 0
      this.waypoint = [BOX.x0 + 6 + this.random() * (BOX.x1 - BOX.x0 - 12), BOX.z0 + 6 + this.random() * (BOX.z1 - BOX.z0 - 12)]
    }
    const diving = this.phase === 'fluke' || (this.phase === 'surface' && this.t > this.d - BREATH)
    // Flukes go up with the tail towards the shore, so the white underside faces whoever is watching
    const want = diving ? Math.PI + this.tilt : Math.atan2(this.waypoint[0] - p.x, this.waypoint[1] - p.z)
    p.yaw += clampTo(wrap(want - p.yaw), -TURN * h, TURN * h)
  }

  private shape() {
    const k = ss(0, BLEND, this.blend)
    const target = this.targetShape()
    const [f, p] = [this.from, this.pose]
    p.y = mix(f.y, target.y, k)
    p.pitch = mix(f.pitch, target.pitch, k)
    p.roll = mix(f.roll, target.roll, k)
    p.bend = mix(f.bend, target.bend, k)
    p.flip = mix(f.flip, target.flip, k)
    p.arch = mix(f.arch, target.arch, k)
    if (this.phase === 'air') this.fly()
  }

  /** The leap itself: height from the throw, the turn in the air from how far through it is */
  private fly() {
    const [p, t] = [this.pose, this.t]
    const u = t / AIR_TIME
    p.y = LAUNCH_Y + LAUNCH_SPEED * t - 0.5 * GRAVITY * t * t
    p.pitch = 1.1 - 2.1 * u + 0.35 * Math.sin(Math.PI * u)
    p.roll = 2.4 * ss(0.1, 0.9, u)
    p.flip = ss(0.08, 0.3, u) - ss(0.78, 0.95, u)
    p.bend = 0.25
    p.arch = 0.3 * Math.sin(Math.PI * u)
  }

  private targetShape(): Shape {
    const [t, d] = [this.t, this.d]
    const u = t / d
    switch (this.phase) {
      case 'deep': {
        const rise = ss(0.7, 1, u)
        return { y: mix(-9, -2.4, rise), pitch: 0.22 * Math.sin(Math.PI * rise), roll: 0, bend: 0.6, flip: 0, arch: 0 }
      }
      case 'surface': return this.breathing()
      case 'fluke': {
        const lift = ss(0, 0.33, u)
        const y = mix(-1.9, -2.6, lift) - 7.4 * ss(0.64, 1, u) ** 1.2
        return { y, pitch: -0.12 - 1.13 * lift - 0.2 * ss(0.6, 1, u), roll: 0, bend: 0.2, flip: 0, arch: lift * (1 - ss(0.7, 1, u)) }
      }
      case 'approach': {
        const down = ss(0, 0.45, u)
        const up = ss(0.45, 1, u)
        return { y: mix(this.from.y, LAUNCH_Y, down), pitch: mix(this.from.pitch, -0.45, down) + 1.55 * up, roll: 0, bend: 0.9, flip: 0, arch: 0 }
      }
      case 'plunge': return { y: LAUNCH_Y + 3 - 8 * (1 - Math.exp(-u * 2.2)), pitch: -1.0 - 0.2 * u, roll: 2.4, bend: 0.5, flip: 0, arch: 0 }
      default: return this.from
    }
  }

  /** Back and hump roll through the surface, the head up first and the tail last */
  private breathing(): Shape {
    const b = ((this.t + this.breathOff) % BREATH) / BREATH
    const hump = ss(0, 0.28, b) - ss(0.55, 0.92, b)
    return { y: -2.35 + 1.4 * hump, pitch: 0.16 * (1 - 2 * ss(0.1, 0.85, b)), roll: 0.05 * Math.sin(b * 6.28), bend: 0.15, flip: 0, arch: 0 }
  }

  /** Raises what happened this step: the blow, the nose breaking out, the splash, the tail going under */
  private watch() {
    const [p, m] = [this.pose, this.marks]
    const nose = axisPoint(p, HALF, 0)
    const tail = axisPoint(p, -HALF, 0)
    const inAir = this.phase === 'air' || this.phase === 'approach'
    if (inAir && !m.exit && m.noseY < 0 && nose[1] >= 0) {
      m.exit = true
      this.emit('exit', [nose[0], 0, nose[2]])
    }
    if (this.phase === 'air' && !m.apex && this.t > AIR_TIME / 2) {
      m.apex = true
      this.emit('apex', [p.x, p.y, p.z])
    }
    if (this.phase === 'air' && !m.splash && this.t > AIR_TIME / 2 && p.y < -0.4) {
      m.splash = true
      this.emit('splash', [p.x, 0, p.z])
    }
    this.watchBreath(m)
    this.watchTail(m, tail)
    m.noseY = nose[1]
    m.tailY = tail[1]
  }

  private watchBreath(m: WhaleSchedule['marks']) {
    if (this.phase !== 'surface') return
    const b = (this.t + this.breathOff) % BREATH
    const cycle = Math.floor((this.t + this.breathOff) / BREATH)
    if (b > 0.28 * BREATH && cycle !== m.blow) {
      m.blow = cycle
      this.emit('blow', axisPoint(this.pose, 3.7, 1.2))
    }
  }

  private watchTail(m: WhaleSchedule['marks'], tail: [number, number, number]) {
    if (this.phase !== 'fluke') return
    if (!m.tailUp && this.t > 0.36 * this.d) {
      m.tailUp = true
      this.emit('tailUp', axisPoint(this.pose, -HALF, 0.3))
    }
    if (m.tailUp && m.tailY >= 0 && tail[1] < 0) this.emit('tailIn', [tail[0], 0, tail[2]])
  }
}

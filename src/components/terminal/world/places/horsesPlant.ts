import * as THREE from 'three'
import { turnOnTop } from './horsesRig'
import type { Leg, Step, Stride } from './horsesStride'

/**
 * A standing hoof this far (metres at the model's own size) from where the pose would have it is stepped back under
 * the horse. A horse does not stand square: one that has halted leaves its hooves where the walk put them unless
 * they are a long way out, and squares up with a step or two at most. One that turns or shifts where it stands
 * steps round with its body, and is held closer.
 */
const ASTRAY = 0.27
const ASTRAY_TURNING = 0.15
const TIDIES = 2
/** Turning or shifting faster than this (radians, model metres a second) a standing horse is on the move, and for so many seconds after */
const TURNS = 0.2
const SHIFTS = 0.05
const STILL_AFTER = 0.5
/** Seconds such a step takes (and when the body is turning over it), how high it lifts the hoof, and the pause before the next leg may follow */
const STEP_TAKES = 0.42
const STEP_TURNING = 0.3
const STEP_LIFTS = 0.07
const STEP_APART = 0.12
/** Seconds for the step that fetches a hoof a walking horse has left too far behind */
const CATCH_UP = 0.24
/** The least a hoof on its way through the air is lifted at the middle of its swing */
const CLEARS = 0.03
/** A hoof this high is clear of the ground and may be carried along */
const CLEAR = 0.015
/** A leg is never asked to stand further from straight down than this share of its length */
const WIDEST = 0.55
/** The most a top joint is moved up or down to put its hoof at the right height */
const GIVE = 0.16

/** One hoof: where it stands in the world, or how it is carried through the air, and what was done to its top joint */
type Foot = {
  planted: boolean
  /** Where it stands, and where it was last shown, in the world */
  lock: THREE.Vector3
  shown: THREE.Vector3
  /** How far from the pose it was when it left the ground (the horse's own frame), and how far through its swing that was */
  carryX: number
  carryZ: number
  from: number
  /** 0..1 through a step taken while standing, below 0 when it takes none */
  step: number
  /** 0 on the ground, 1 once it has left it; and the height it was last carried at */
  air: number
  lift: number
  /** It was found out of reach of its leg last frame */
  over: boolean
  /** 0..1 how free it is to be carried along: all of it once it has cleared the ground */
  loose: number
  /** Heights of the hoof joint and of the toe over the horse's own ground when it stands */
  stands: number
  toe: number
  /** How high the clip carries the hoof through the air, for every sample of the walk */
  lifts: Float32Array
  seat: THREE.Vector3
  wrote: THREE.Vector3
}

const [TOP, HOOF, TIP, WANT, DOWN, TO, SPOT] = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()]
const [FRAME, TURN] = [new THREE.Quaternion(), new THREE.Quaternion()]
const STEP: Step = { down: true, through: 0, at: 0 }
const ease = (k: number) => k * k * (3 - 2 * k)
const clamp01 = (k: number) => Math.min(1, Math.max(0, k))
const liftAt = (lifts: Float32Array, at: number) => {
  const [n, i] = [lifts.length, Math.floor(at)]
  return n ? lifts[i % n] + (lifts[(i + 1) % n] - lifts[i % n]) * (at - i) : 0
}

/**
 * How high the walk carries a hoof through the air, sample by sample. A hoof is as high as the lower of its joint and
 * its toe, each against where it is when the horse stands; what counts as lift is what it rises over the line from
 * where it left the ground to where it lands.
 */
function liftsOf(leg: Leg, stands: number, toe: number): Float32Array {
  const n = leg.hoofY.length
  const sole = (i: number) => Math.min(leg.hoofY[i] - stands, leg.tipY[i] - toe)
  const [start, end] = [sole(leg.start), sole((leg.start + leg.steps) % Math.max(1, n))]
  return Float32Array.from({ length: n }, (_, i) => {
    const since = (i - leg.start + n) % n
    const through = (since - leg.steps) / (n - leg.steps)
    return since <= leg.steps ? 0 : Math.max(0, sole(i) - (end + (start - end) * through))
  })
}

/**
 * Hooves that stay where they were put down. Clips and the body's way over the ground never agree exactly: while one
 * clip fades into another, when the horse turns on the spot, drifts, slows. So every hoof on the ground is held to
 * its place in the world, by turning its leg from the top joint, and the joint is moved up or down the little that
 * keeps the hoof at standing height whatever the angle of the leg. A hoof in the air is carried from where it stood
 * to where the pose wants it. A standing horse whose hoof has been left too far out steps it back under itself.
 * Make it while the horse stands as its clip has it; call `update` each frame after everything else has posed it.
 */
export class Planting {
  private readonly feet: Foot[]
  private rested = 0
  private begun = false
  /** Steps taken to square up since it last walked, turned or shifted; seconds left of being on the move; and where it stood last frame */
  private tidied = 0
  private astir = 0
  private yaw = 0
  private readonly was = new THREE.Vector3()
  /** How far the body should be lowered (negative) for the legs to reach the ground without their joints giving: eased, for next frame */
  sink = 0

  /** `ground` answers the height at which the horse's own origin would stand at a spot in the world: the snow, less what the hooves sink in */
  constructor(private readonly root: THREE.Object3D, private readonly stride: Stride, private readonly ground: (x: number, z: number) => number) {
    root.updateMatrixWorld(true)
    this.feet = stride.legs.map((leg) => {
      root.worldToLocal(leg.hoof.getWorldPosition(HOOF))
      root.worldToLocal(leg.tip.getWorldPosition(TIP))
      const seat = leg.top.position.clone()
      return { planted: true, lock: new THREE.Vector3(), shown: new THREE.Vector3(), carryX: 0, carryZ: 0, from: 0, step: -1, air: 0, lift: 0, loose: 0, over: false, stands: HOOF.y, toe: TIP.y, lifts: liftsOf(leg, HOOF.y, TIP.y), seat, wrote: seat.clone() }
    })
  }

  /** How many hooves are in the air */
  get aloft(): number {
    return this.feet.reduce((n, foot) => n + (foot.planted ? 0 : 1), 0)
  }

  /** The horse has been moved without being posed: at the next `update` every hoof stands where the pose then has it */
  forget() {
    this.begun = false
    this.astir = 0
    for (const foot of this.feet) Object.assign(foot, { planted: true, step: -1, air: 0, loose: 0, over: false })
  }

  /** Where hoof `k` was last put, in the world */
  shownAt(k: number): THREE.Vector3 {
    return this.feet[k].shown
  }

  /** The top joint, the hoof under it and its toe as the pose has them, in the horse's own frame: TOP, HOOF and TIP */
  private measure(k: number) {
    const [leg, foot] = [this.stride.legs[k], this.feet[k]]
    // A mixer only writes what its clip moves: what was put there by hand last frame is taken back first
    if (leg.top.position.equals(foot.wrote)) leg.top.position.copy(foot.seat)
    else foot.seat.copy(leg.top.position)
    this.root.worldToLocal(leg.top.getWorldPosition(TOP))
    this.root.worldToLocal(leg.hoof.getWorldPosition(HOOF))
    this.root.worldToLocal(leg.tip.getWorldPosition(TIP))
  }

  /** Puts a hoof down where it was last shown */
  private plant(foot: Foot) {
    foot.planted = true
    foot.step = -1
    foot.lock.copy(foot.shown)
  }

  /** Lets a hoof go from where it stands: from here on it is carried to where the pose has it */
  private release(foot: Foot, through: number): Foot {
    this.root.worldToLocal(SPOT.copy(foot.lock))
    foot.planted = false
    foot.loose = 0
    foot.carryX = SPOT.x - HOOF.x
    foot.carryZ = SPOT.z - HOOF.z
    foot.from = Math.min(through, 0.95)
    return foot
  }

  /** Whether a hoof is down or up this frame; answers how far through its way through the air it is */
  private phase(k: number, foot: Foot, dt: number, walking: boolean, u: number, vigour: number): number {
    // Left further behind than the leg is long: it is fetched with a step of its own, whatever the walk says
    if (foot.over && foot.planted) {
      this.release(foot, 0).step = 0
      this.tidied += 1
    }
    if (foot.step >= 0) {
      foot.step += dt / (walking ? CATCH_UP : this.astir > 0 ? STEP_TURNING : STEP_TAKES)
      foot.lift = STEP_LIFTS * Math.sin(Math.PI * clamp01(foot.step))
      if (foot.step >= 1) this.plant(foot)
      return clamp01(foot.step)
    }
    if (!walking) {
      // Caught in the air by a halt: it comes straight down
      if (!foot.planted) this.plant(foot)
      return 0
    }
    const step = this.stride.stepOf(k, u, STEP)
    if (step.down && !foot.planted) this.plant(foot)
    else if (!step.down && foot.planted) this.release(foot, step.through)
    // Never carried along the ground: a hoof that travels clears it, however flat the clip's swing just there
    if (!step.down) foot.lift = Math.max(liftAt(foot.lifts, step.at) * vigour, CLEARS * Math.sin(Math.PI * step.through))
    return step.through
  }

  /** Where the hoof should be, in the horse's own frame, into WANT */
  private aim(foot: Foot, through: number, dt: number) {
    foot.air += ((foot.planted ? 0 : 1) - foot.air) * (1 - Math.exp(-dt * 14))
    this.root.worldToLocal(WANT.copy(foot.lock))
    if (!foot.planted) {
      // Up first, then away: until it is clear of the ground it stays over the spot it stood on
      foot.loose = Math.max(foot.loose, clamp01((foot.lift * foot.air) / CLEAR))
      const left = 1 - ease(clamp01((through - foot.from) / (1 - foot.from)))
      WANT.x += (HOOF.x + foot.carryX * left - WANT.x) * foot.loose
      WANT.z += (HOOF.z + foot.carryZ * left - WANT.z) * foot.loose
    }
  }

  /** Turns the leg from its top joint so the hoof is over WANT, then moves the joint so it is as high as it should be; answers how far the joint had to give */
  private solve(k: number, foot: Foot): number {
    const leg = this.stride.legs[k]
    DOWN.subVectors(HOOF, TOP)
    const long = DOWN.length() || 1
    TO.set(WANT.x - TOP.x, 0, WANT.z - TOP.z)
    const out = TO.length()
    // Nearly out of reach: it will be fetched. Out of reach: until then it is dragged along at arm's length
    foot.over = foot.planted && out > 0.85 * WIDEST * long
    if (out > WIDEST * long) {
      TO.multiplyScalar((WIDEST * long) / out)
      WANT.set(TOP.x + TO.x, WANT.y, TOP.z + TO.z)
      if (foot.planted) this.root.localToWorld(foot.lock.copy(WANT))
    }
    TO.y = -Math.sqrt(long * long - TO.lengthSq())
    TURN.setFromUnitVectors(DOWN.divideScalar(long), SPOT.copy(TO).divideScalar(long))
    turnOnTop(leg.top, TURN, FRAME)
    // The snow right under the hoof, as the horse's own frame has it: the body leans, the ground does not follow
    this.root.localToWorld(SPOT.set(WANT.x, 0, WANT.z))
    const snow = (this.ground(SPOT.x, SPOT.z) - SPOT.y) / this.root.scale.y
    // The lower of joint and toe is what stands: on the snow as when the horse stands, or as high over it as the swing has it
    const toe = TOP.y + TIP.sub(TOP).applyQuaternion(TURN).y
    const give = snow + foot.lift * foot.air - Math.min(TOP.y + TO.y - foot.stands, toe - foot.toe)
    const by = THREE.MathUtils.clamp(give, -GIVE, GIVE)
    this.root.localToWorld(SPOT.set(TOP.x, TOP.y + by, TOP.z))
    if (leg.top.parent) leg.top.position.copy(leg.top.parent.worldToLocal(SPOT))
    foot.wrote.copy(leg.top.position)
    this.root.localToWorld(foot.shown.set(WANT.x, TOP.y + TO.y + by, WANT.z))
    return give
  }

  /** Whether the body is turning or shifting over its hooves: by where it stands now against the frame before */
  private stirring(dt: number, walking: boolean) {
    const e = this.root.matrixWorld.elements
    const yaw = Math.atan2(e[8], e[10])
    const turned = Math.abs(Math.atan2(Math.sin(yaw - this.yaw), Math.cos(yaw - this.yaw)))
    const shifted = Math.hypot(e[12] - this.was.x, e[14] - this.was.z) / (this.root.scale.x || 1)
    if (this.begun && dt > 0 && (turned > TURNS * dt || shifted > SHIFTS * dt)) this.astir = STILL_AFTER
    else this.astir = Math.max(0, this.astir - dt)
    if (walking || this.astir > 0) this.tidied = 0
    this.yaw = yaw
    this.was.set(e[12], e[13], e[14])
  }

  /**
   * A standing horse's hoof that is furthest from where it belongs sets off back: one at a time, or, while the body
   * turns over them, the one across the horse from a hoof already half way through its step, as at a trot
   */
  private tidy(dt: number) {
    const up = this.feet.findIndex((foot) => !foot.planted)
    const turning = this.astir > 0
    this.rested = up >= 0 ? 0 : this.rested + dt
    const pair = turning && this.aloft === 1 && this.feet[up].step > 0.5 ? this.feet.length - 1 - up : -1
    if (up >= 0 ? pair < 0 : this.rested < STEP_APART) return
    if (!turning && this.tidied >= TIDIES) return
    let [worst, far] = [-1, turning ? ASTRAY_TURNING : ASTRAY]
    this.feet.forEach((foot, k) => {
      if (pair >= 0 && k !== pair) return
      this.measure(k)
      this.root.worldToLocal(SPOT.copy(foot.lock))
      const off = Math.hypot(SPOT.x - HOOF.x, SPOT.z - HOOF.z)
      if (off > far) [worst, far] = [k, off]
    })
    if (worst < 0) return
    this.measure(worst)
    this.release(this.feet[worst], 0).step = 0
    this.tidied += 1
  }

  /**
   * `walking`: the walk is the clip it is in or going over to, `u` of the way through (0..1); `vigour` lifts the
   * hooves higher than the clip does, as a horse that goes collected does. Call after the mixer,
   * the stride and whatever else poses the horse; nothing may turn the legs afterwards.
   */
  update(dt: number, walking: boolean, u: number, vigour = 1) {
    this.root.updateMatrixWorld(true)
    this.root.getWorldQuaternion(FRAME)
    this.stirring(dt, walking)
    if (!walking) this.tidy(dt)
    let [gave, standing] = [0, 0]
    this.feet.forEach((foot, k) => {
      this.measure(k)
      if (!this.begun) this.root.localToWorld(foot.shown.copy(HOOF))
      if (!this.begun) foot.lock.copy(foot.shown)
      const through = this.phase(k, foot, dt, walking, u, vigour)
      this.aim(foot, through, dt)
      const give = this.solve(k, foot)
      if (foot.planted) [gave, standing] = [gave + give, standing + 1]
    })
    this.begun = true
    this.stride.keep()
    if (standing > 0) this.sink = THREE.MathUtils.clamp(this.sink + (gave / standing) * (1 - Math.exp(-dt * 6)), -0.2, 0.06)
  }
}

import * as THREE from 'three'
import { Actor, slices } from '../creatures/actor'
import { Watch, type View } from '../creatures/sight'
import { groundAt } from '../terrain'
import { Route, eased, easedSpeed, newPose, perchToPerch } from './birdsFlight'
import { chooseRoost, type Roost } from './birdsPerches'
import { croak } from './birdsSound'

/** The model's one long take, cut up: seconds from and to */
const TAKES: Record<string, [number, number]> = {
  stand: [0, 0.4],
  caw: [0.7, 1.5],
  peck: [1.4, 3.5],
  look: [3.5, 4.4],
  takeoff: [6.85, 7.55],
  flap: [7.55, 8.35],
  glide: [8.9, 9.6],
  land: [9.7, 10.4],
}
export const ravenClips = (take: THREE.AnimationClip) => slices(take, TAKES)

/** Nearer than this and it is off; still within arm's reach of somebody who comes up slowly and stops */
const FLEE = 2.3
const CRUISE = 8.5
const HOP = 0.3
/** Seconds more a hop takes for every radian it turns the bird: right round is two or three hops' worth, not one */
const HOP_TURN = 0.2
/** Before it goes it sinks on its legs for this long, leaning forward, and then springs */
const CROUCH = { for: 0.2, sink: 0.03, lean: 0.3, spring: 0.2 }
/** Off the ground it runs two hops with its wings coming out before they carry it: seconds, and how high a hop is */
const RUN = { for: 0.5, hops: 2, high: 0.05 }
/** Coming in it beats to brake for this long, reared back this far, and puts its wings away only once it stands */
const BRAKE = { for: 1.3, rear: 0.4, clip: 0.55 }
type Events = { aloft: (up: boolean) => void; landed: (roost: number) => void }
type Doing = 'stand' | 'peck' | 'look' | 'caw' | 'hop'

const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a))
const UP = new THREE.Vector3(0, 1, 0)
const [PARENT, TURN, LOCAL] = [new THREE.Quaternion(), new THREE.Quaternion(), new THREE.Quaternion()]

/** One raven: stands about on a roost pecking, hopping and looking round, croaks, and flies to another when crowded */
export class Raven {
  readonly actor: Actor
  readonly root: THREE.Object3D
  private readonly watch: Watch
  private readonly head: THREE.Object3D | undefined
  private readonly pose = newPose()
  private aloft = false
  private to: number
  private route: Route | null = null
  private t = 0
  private dur = 1
  private doing: Doing = 'stand'
  private until = 2
  private yaw: number
  private readonly hop = { t: 1, dur: HOP, x0: 0, z0: 0, yaw0: 0, x1: 0, z1: 0, yaw1: 0 }
  private gaze = 0
  private gazeGoal = 0
  private gazeIn = 0
  private croakIn: number
  private leaveIn: number
  private startled = -1
  private sprung = false

  constructor(
    model: { scene: THREE.Object3D; animations: THREE.AnimationClip[] },
    clips: THREE.AnimationClip[],
    private readonly roosts: Roost[],
    public at: number,
    private readonly random: () => number,
    private readonly events: Events,
    private readonly pitch = 1
  ) {
    this.actor = new Actor(model, clips)
    this.root = this.actor.root
    this.root.rotation.order = 'YXZ'
    this.watch = new Watch(this.root)
    this.head = this.root.getObjectByName('CROW__Head_05')
    this.to = at
    this.yaw = roosts[at].face
    this.croakIn = 6 + random() * 20
    this.leaveIn = 35 + random() * 50
    this.settle()
  }

  /** Touched: it bows and croaks back */
  greet(camera: THREE.Vector3) {
    if (this.aloft) return
    this.act('caw', 0.9)
    croak(camera.distanceTo(this.root.position), this.pitch, 3)
  }

  /** Its mate has gone up: it follows after a moment */
  startle(after: number) {
    if (!this.aloft && this.startled < 0) this.startled = after
  }

  /** The roost it is on, or on its way to */
  get bound(): number {
    return this.aloft ? this.to : this.at
  }

  /**
   * `mate` is the roost the other raven is on or bound for. True on the frame it takes off. It always goes where it
   * is going; with a `view`, its bones are only moved when it is in it, and from far off every few frames.
   */
  frame(dt: number, time: number, camera: THREE.Vector3, mate: number, view?: View): boolean {
    let left = false
    if (this.aloft) this.fly(dt)
    else left = this.perch(dt, camera, mate)
    const due = view ? this.watch.take(view, dt) : dt
    if (due > 0) this.actor.update(due)
    this.look(dt, time, camera, due > 0)
    return left
  }

  private settle() {
    const roost = this.roosts[this.at]
    this.root.position.set(roost.x, roost.y, roost.z)
    this.root.rotation.set(0, this.yaw, 0)
    this.actor.play('stand')
  }

  private act(doing: Doing, seconds: number) {
    this.doing = doing
    this.until = seconds
    if (doing === 'hop') this.startHop()
    else this.actor.play(doing, { once: doing !== 'stand', fade: 0.25 })
  }

  /** A hop is a turn on the spot, and where there is room a short jump to one side as well */
  private startHop() {
    const roost = this.roosts[this.at]
    const [h, p] = [this.hop, this.root.position]
    const reach = roost.room * this.random()
    const way = this.random() * Math.PI * 2
    Object.assign(h, { t: 0, x0: p.x, z0: p.z, yaw0: this.yaw, x1: roost.x + Math.sin(way) * reach, z1: roost.z + Math.cos(way) * reach })
    // It turns to face the way it jumps; on a gable it only swings a little either side of where it looks out
    h.yaw1 = roost.room > 0 && reach > 0.15 ? Math.atan2(h.x1 - h.x0, h.z1 - h.z0) : roost.face + (this.random() - 0.5) * 1.6
    h.dur = HOP + Math.abs(wrap(h.yaw1 - h.yaw0)) * HOP_TURN
    this.actor.play('stand')
  }

  private hopping(dt: number) {
    const h = this.hop
    if (h.t >= 1) return
    h.t = Math.min(1, h.t + dt / h.dur)
    const roost = this.roosts[this.at]
    const [x, z] = [h.x0 + (h.x1 - h.x0) * h.t, h.z0 + (h.z1 - h.z0) * h.t]
    const floor = roost.room > 0 ? groundAt(x, z) : roost.y
    this.yaw = h.yaw0 + wrap(h.yaw1 - h.yaw0) * h.t
    // A long turn is done in several bounces
    this.root.position.set(x, floor + Math.abs(Math.sin(h.t * Math.PI * Math.round(h.dur / HOP))) * 0.09, z)
    this.root.rotation.set(0, this.yaw, 0)
  }

  private perch(dt: number, camera: THREE.Vector3, mate: number): boolean {
    const p = this.root.position
    const near = Math.hypot(camera.x - p.x, camera.z - p.z)
    this.hopping(dt)
    this.until -= dt
    this.leaveIn -= dt
    this.croakIn -= dt
    let follows = false
    if (this.startled >= 0) {
      this.startled -= dt
      follows = this.startled < 0
    }
    const crowded = near < FLEE && Math.abs(camera.y - p.y) < 3.5
    if (crowded || this.leaveIn < 0 || follows) {
      this.takeOff(camera, mate)
      return true
    }
    if (this.croakIn < 0 && this.hop.t >= 1) {
      this.croakIn = 14 + this.random() * 26
      this.act('caw', 0.9)
      croak(camera.distanceTo(p), this.pitch, this.random() < 0.4 ? 3 : 2)
    } else if (this.until < 0) this.next()
    return false
  }

  private next() {
    const roll = this.random()
    if (roll < 0.3) this.act('hop', HOP + 0.8 + this.random())
    else if (roll < 0.5) this.act('peck', 2.1)
    else if (roll < 0.68) this.act('look', 0.9)
    else this.act('stand', 1.2 + this.random() * 2.5)
  }

  private takeOff(camera: THREE.Vector3, mate: number) {
    const p = this.root.position
    this.to = chooseRoost(this.roosts, this.at, mate, camera, this.random())
    const from = { x: p.x, y: p.y, z: p.z, face: this.yaw }
    const [side, height] = [this.random() < 0.5 ? 1 : -1, 5 + this.random() * 3]
    const [one, other] = [side, -side].map((way) => new Route(perchToPerch(from, this.roosts[this.to], groundAt, way, height)))
    // Either way round, unless that way is a great deal further
    this.route = one.length > other.length * 1.5 ? other : one
    this.dur = this.route.length / CRUISE + 1.4
    this.t = -CROUCH.for
    this.sprung = false
    this.hop.t = 1
    this.aloft = true
    this.startled = -1
    this.root.position.y = this.floor(p.x, p.z)
    this.events.aloft(true)
  }

  private floor(x: number, z: number) {
    const roost = this.roosts[this.at]
    return roost.room > 0 ? groundAt(x, z) : roost.y
  }

  /** How far down on its legs and forward it is: into the crouch before it goes, and out of it as it springs */
  private crouched(): number {
    if (this.t < 0) return THREE.MathUtils.smoothstep(this.t, -CROUCH.for, 0)
    return 1 - THREE.MathUtils.smoothstep(this.t, 0, CROUCH.spring)
  }

  /** The height it is at early on: off the ground it runs a couple of hops before the air has it, `y` being the route's */
  private running(x: number, y: number, z: number): number {
    if (this.roosts[this.at].room <= 0 || this.t >= RUN.for) return y
    const k = this.t / RUN.for
    const hop = groundAt(x, z) + Math.abs(Math.sin(k * Math.PI * RUN.hops)) * RUN.high
    return THREE.MathUtils.lerp(hop, Math.max(y, hop), THREE.MathUtils.smoothstep(k, 0.6, 1))
  }

  private fly(dt: number) {
    const route = this.route
    if (!route) return
    this.t += dt
    const low = this.crouched()
    if (this.t < 0) {
      this.root.position.y = this.floor(this.root.position.x, this.root.position.z) - CROUCH.sink * low
      this.root.rotation.x = CROUCH.lean * low
      return
    }
    if (!this.sprung) this.actor.play('takeoff', { once: true, fade: 0.12 })
    this.sprung = true
    const left = this.dur - this.t
    const u = Math.min(1, this.t / this.dur)
    const pose = route.at(route.length * eased(u), (route.length / this.dur) * easedSpeed(u), this.pose)
    // Upright on the roost at both ends, lying along its way in between
    const lying = THREE.MathUtils.smoothstep(Math.min(this.t, left), 0.1, 1)
    // Reared back against its way as it brakes, most just before its feet come down
    const rear = BRAKE.rear * THREE.MathUtils.smoothstep(left, 0, 0.2) * (1 - THREE.MathUtils.smoothstep(left, 0.35, BRAKE.for))
    this.root.position.set(pose.x, this.running(pose.x, pose.y, pose.z) - CROUCH.sink * low, pose.z)
    this.root.rotation.set(-pose.pitch * 0.7 * lying - rear + CROUCH.lean * low, pose.heading, pose.bank * lying)
    if (left < BRAKE.clip) this.actor.play('land', { once: true, fade: 0.2 })
    else if (this.t > 0.6) this.actor.play(left > BRAKE.for && pose.pitch < -0.12 ? 'glide' : 'flap', { fade: 0.35 })
    if (u >= 1) this.land()
  }

  private land() {
    this.aloft = false
    this.at = this.to
    this.yaw = this.roosts[this.at].face
    this.leaveIn = 40 + this.random() * 60
    this.doing = 'stand'
    this.until = 1.2
    const roost = this.roosts[this.at]
    this.root.position.set(roost.x, roost.y, roost.z)
    this.root.rotation.set(0, this.yaw, 0)
    this.events.landed(this.at)
    this.events.aloft(false)
  }

  /**
   * The head goes round in quick looks, at the visitor when one is near; laid over whatever the clip is doing, so
   * only on a frame the clip has just `posed` it
   */
  private look(dt: number, time: number, camera: THREE.Vector3, posed: boolean) {
    const p = this.root.position
    this.gazeIn -= dt
    if (this.gazeIn < 0) {
      this.gazeIn = 0.5 + this.random() * 1.6
      const near = Math.hypot(camera.x - p.x, camera.z - p.z) < 14
      const idle = Math.sin(time * 0.7 + this.pitch * 40) * 0.8
      this.gazeGoal = this.aloft || this.doing === 'peck' ? 0 : THREE.MathUtils.clamp(near && this.random() < 0.75 ? wrap(Math.atan2(camera.x - p.x, camera.z - p.z) - this.yaw) : idle, -1.25, 1.25)
    }
    this.gaze = THREE.MathUtils.damp(this.gaze, this.gazeGoal, 11, dt)
    if (!posed || !this.head?.parent || Math.abs(this.gaze) < 1e-3) return
    this.head.parent.getWorldQuaternion(PARENT)
    TURN.setFromAxisAngle(UP, this.gaze)
    this.head.quaternion.premultiply(LOCAL.copy(PARENT).invert().multiply(TURN).multiply(PARENT))
  }

  dispose() {
    this.actor.dispose()
  }
}

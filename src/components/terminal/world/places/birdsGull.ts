import * as THREE from 'three'
import { Actor, slices } from '../creatures/actor'
import { Watch, type View } from '../creatures/sight'
import { handOver } from '../creatures/fade'
import { Route, newPose, onLane, paced, pacedSpeed, rowing, turns, type Lane, type Perch } from './birdsFlight'
import type { Head } from './birdsLook'
import { gullCry } from './birdsSound'

/** The model's one take, cut up: a full beat of the wings, and a stretch where they are held out */
const TAKES: Record<string, [number, number]> = { row: [0.05, 1.25], glide: [4, 6] }
export const gullClips = (take: THREE.AnimationClip) => slices(take, TAKES)

/** How much of the clip's beat is laid over the glide: the clip claps its wings together, which is too much for a gull crossing the sky */
const BEAT = 0.5
/** Metres a second on the way down to a post and back up from it, and what it springs off the post at */
const SPEED = 5.5
const SPRING = 1.8
/** How far behind a post it lines up to come in, and how far in front of it it is clear to turn away */
const GATE = 6
const CLEAR = 5
/** A way through the air: where it starts and ends, the headings there, and points to fly through before and after */
type Leg = { from: Perch; to: Perch; lead: THREE.Vector3[]; tail: THREE.Vector3[] }
type Mode = 'soar' | 'down' | 'stand' | 'up'
/**
 * What the one gull that comes down needs: where it may stand, the standing bird it turns into while it does, and
 * `blend`, which shows so much (0..1) of the standing bird and of the flying one, its wings folded by `fold` (0..1)
 */
export type Visits = { stands: Perch[]; still: THREE.Object3D; head: Head; blend: (still: number, flying: number, fold: number) => void }
/**
 * Seconds on the post as the bird that flies: landed, it folds its wings and draws itself up, and only then does the
 * standing bird fill in, so both have one outline while both are there. Leaving is that backwards, and it is off the
 * post once its wings are most of the way out again.
 */
const LAND = 0.85
const LEAVE = 0.8
/** Of that time, as shares: the wings are shut by the first, the swap is from the second on, and it is gone from the post below the third */
const FOLDED_BY = 0.55
const SWAP_FROM = 0.42
const GONE_BY = 0.2
/** Nose up as it brakes over the post, and how much faster it beats then; and nose up more than its way is as it climbs off it */
const FLARE = 0.8
const CLIMB = 0.3
const BRAKING = 0.6
/** The flying bird hangs from its tail and has no legs: where it is held so that its body is the standing one's, and how that one's back slopes */
const BODY = { back: 0.2, up: 0.15, pitch: 0.3 }
/** How far it sinks on its legs as it takes its weight, and before it springs */
const DIP = 0.03

const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a))
const ahead = (p: { x: number; y: number; z: number }, heading: number, far: number, up: number) => new THREE.Vector3(p.x + Math.sin(heading) * far, p.y + up, p.z + Math.cos(heading) * far)

/** One gull over the fjord: round and round its lane, rowing now and then, crying; one of them comes down to the pier */
export class Gull {
  readonly actor: Actor
  private readonly root: THREE.Object3D
  private readonly watch: Watch
  private readonly row: THREE.AnimationAction
  private readonly glide: THREE.AnimationAction
  private readonly pose = newPose()
  private mode: Mode = 'soar'
  private beat = 0
  private route: Route | null = null
  private t = 0
  private dur = 1
  /** The speed it sets out and arrives at, as shares of SPEED */
  private ends = [0, 0]
  private stand = 0
  private visitIn: number
  private cryIn: number
  private gaze = 0
  private gazeGoal = 0
  private gazeIn = 0
  private nod = 0
  /** 0 the bird that flies … 1 the bird that stands */
  private stood = 0
  private readonly shares: [number, number] = [0, 0]

  constructor(
    model: { scene: THREE.Object3D; animations: THREE.AnimationClip[] },
    clips: THREE.AnimationClip[],
    private readonly lane: Lane,
    private readonly seed: number,
    private readonly random: () => number,
    private readonly visits?: Visits
  ) {
    this.actor = new Actor(model, clips)
    this.root = this.actor.root
    this.root.rotation.order = 'YXZ'
    this.watch = new Watch(this.root)
    const [row, glide] = ['row', 'glide'].map((name) => this.actor.mixer.clipAction(clips.find((c) => c.name === name) as THREE.AnimationClip))
    this.row = row.play()
    this.glide = glide.play()
    // Each bird in its own part of the beat, or the three row in step
    this.row.time = (seed * 0.37) % 1.2
    this.visitIn = 22 + random() * 20
    this.cryIn = 8 + seed * 9 + random() * 20
  }

  /** It always goes where it is going; with a `view`, its wings are only moved when it is in it, and from far off every few frames */
  frame(dt: number, time: number, camera: THREE.Vector3, view?: View) {
    if (this.mode === 'soar') {
      this.soar(dt, time)
      // One of them comes down to the pier now and then
      if (this.visits && (this.visitIn -= dt) < 0) this.comeDown(camera, time)
    } else if (this.mode === 'stand') this.standing(dt, time, camera)
    else this.between(dt, time)
    // While it is both birds on the post, the flying one is drawn up to stand
    if (this.mode === 'stand' && this.stood < 1) this.place(FLARE)
    this.row.setEffectiveWeight(this.beat * BEAT)
    this.glide.setEffectiveWeight(1 - this.beat * BEAT)
    const due = view ? this.watch.take(view, dt) : dt
    if (due > 0 && (this.mode !== 'stand' || this.stood < 1)) this.actor.update(due)
    if (this.visits) this.swap(dt)
    this.cryIn -= dt
    if (this.cryIn < 0) {
      this.cryIn = 30 + this.random() * 50
      this.nod = this.mode === 'stand' ? 1 : 0
      gullCry(camera.distanceTo(this.mode === 'stand' && this.visits ? this.visits.still.position : this.root.position), 0.94 + (this.seed % 3) * 0.06)
    }
  }

  /** Feet on the post: the wings fold and then the standing bird fills in as the flying one thins out; and the other way as it springs off */
  private swap(dt: number) {
    const to = this.mode === 'stand' ? 1 : 0
    if (this.stood === to || !this.visits) return
    this.stood = THREE.MathUtils.clamp(this.stood + (to ? dt / LAND : -dt / LEAVE), 0, 1)
    const k = THREE.MathUtils.clamp((this.stood - SWAP_FROM) / (1 - SWAP_FROM), 0, 1)
    // The one that goes and the one that comes: the flying bird goes when it lands, the standing one when it leaves
    const [goes, comes] = handOver(to ? k : 1 - k, this.shares)
    if (to) this.visits.blend(comes, goes, this.folded)
    else this.visits.blend(goes, comes, this.folded)
    this.visits.still.position.y = this.visits.stands[this.stand].y - this.dip
  }

  /** How far its wings are shut, 0..1 */
  private get folded(): number {
    return THREE.MathUtils.smoothstep(this.stood, 0, FOLDED_BY)
  }

  /** Metres it has sunk on its legs: most halfway through landing or leaving */
  private get dip(): number {
    return DIP * Math.sin(Math.PI * this.stood)
  }

  /** Puts it where its pose says, nose up by `lift` more; as its wings shut it comes to hold itself as the standing bird does */
  private place(lift = 0) {
    const pose = this.pose
    this.root.position.set(pose.x, pose.y - this.dip, pose.z)
    this.root.rotation.set(-THREE.MathUtils.lerp(pose.pitch + lift, BODY.pitch, this.folded), pose.heading, pose.bank)
  }

  private soar(dt: number, time: number) {
    const pose = onLane(this.lane, time, this.pose)
    this.beat = THREE.MathUtils.damp(this.beat, rowing(time, this.seed, pose.pitch) ? 1 : 0, 2.5, dt)
    this.place()
  }

  /** Whichever way round is shorter: turning to one side or the other, levelling off from the one height to the other */
  private way({ from, to, lead, tail }: Leg): Route {
    const [one, other] = [1, -1].map((side) => {
      const flat = turns(from, from.face, to, to.face, side)
      const middle = flat.map((spot, i) => new THREE.Vector3(spot.x, from.y + (to.y - from.y) * THREE.MathUtils.smoothstep(i / Math.max(1, flat.length - 1), 0, 1), spot.z))
      return new Route([...lead, ...middle, ...tail])
    })
    return one.length < other.length ? one : other
  }

  /** How fast it goes round its lane at `time`, as a share of SPEED */
  private laneSpeed(time: number): number {
    const [a, b] = [onLane(this.lane, time - 0.25, newPose()), onLane(this.lane, time + 0.25, newPose())]
    return Math.min(1, Math.hypot(b.x - a.x, b.y - a.y, b.z - a.z) / 0.5 / SPEED)
  }

  private setOut(route: Route, from: number, to: number) {
    this.route = route
    this.ends = [from, to]
    this.dur = route.length / (SPEED * (1 - (0.22 * (2 - from - to)) / 2))
    this.t = 0
  }

  /** Picks a post nobody is standing by, and a way down to it that turns in behind it and comes in over its tail */
  private comeDown(camera: THREE.Vector3, time: number) {
    const { stands } = this.visits as Visits
    const free = stands.map((_, i) => i).filter((i) => Math.hypot(stands[i].x - camera.x, stands[i].z - camera.z) > 6)
    if (!free.length) {
      this.visitIn = 10
      return
    }
    this.stand = free[Math.floor(this.random() * free.length)]
    const [to, now] = [stands[this.stand], this.pose]
    const gate = ahead(to, to.face + Math.PI, GATE, 2.2)
    const tail = [ahead(to, to.face + Math.PI, 1.6 + BODY.back, 0.5 + BODY.up), ahead(to, to.face + Math.PI, BODY.back, BODY.up)]
    const leg = { from: { ...now, face: now.heading }, to: { x: gate.x, y: gate.y, z: gate.z, face: to.face }, lead: [], tail }
    // It starts at the speed it was soaring at and has none left when its feet touch
    this.setOut(this.way(leg), this.laneSpeed(time), 0)
    this.mode = 'down'
  }

  /** On the way down or up: along the route, rowing hard near the post, nose up and beating faster as it brakes */
  private between(dt: number, time: number) {
    const route = this.route
    if (!route) return
    // It is not off the post before its wings are out
    if (this.mode === 'down' || this.stood < GONE_BY) this.t += dt
    const u = Math.min(1, this.t / this.dur)
    const down = this.mode === 'down'
    const [from, to] = this.ends
    route.at(route.length * paced(u, from, to), (route.length / this.dur) * pacedSpeed(u, from, to), this.pose)
    const close = down ? THREE.MathUtils.smoothstep(u, 0.72, 0.97) : 1 - THREE.MathUtils.smoothstep(u, 0.05, 0.5)
    this.beat = THREE.MathUtils.damp(this.beat, close > 0.1 || !down ? 1.6 : 0, 5, dt)
    this.row.timeScale = 1 + (down ? BRAKING * close : 0)
    this.place(close * (down ? FLARE : CLIMB))
    if (u < 1) return
    if (down) this.alight()
    else {
      this.mode = 'soar'
      this.soar(0, time)
    }
  }

  private alight() {
    const { stands, still } = this.visits as Visits
    const to = stands[this.stand]
    still.position.set(to.x, to.y, to.z)
    still.rotation.set(0, to.face, 0)
    this.mode = 'stand'
    this.t = 0
    this.dur = 28 + this.random() * 25
  }

  /** Stood on its post: looks about, shifts round a little, and is off when its time is up or somebody comes close */
  private standing(dt: number, time: number, camera: THREE.Vector3) {
    const { still, head, stands } = this.visits as Visits
    const to = stands[this.stand]
    this.t += dt
    this.gazeIn -= dt
    if (this.gazeIn < 0) {
      this.gazeIn = 0.8 + this.random() * 2.4
      const near = camera.distanceTo(still.position) < 12
      this.gazeGoal = near ? THREE.MathUtils.clamp(wrap(Math.atan2(camera.x - to.x, camera.z - to.z) - still.rotation.y), -0.9, 0.9) : (this.random() - 0.5) * 1.5
    }
    this.gaze = THREE.MathUtils.damp(this.gaze, this.gazeGoal, 9, dt)
    this.nod = THREE.MathUtils.damp(this.nod, 0, 1.2, dt)
    head.uYaw.value = this.gaze
    head.uNod.value = -0.45 * this.nod
    still.rotation.y = to.face + Math.sin(time * 0.11) * 0.5
    if (this.t > this.dur || Math.hypot(camera.x - to.x, camera.z - to.z) < 3) this.leave(time)
  }

  private leave(time: number) {
    const { stands, still } = this.visits as Visits
    const from = { ...stands[this.stand], face: still.rotation.y }
    const post = ahead(from, from.face + Math.PI, BODY.back, BODY.up)
    const clear = ahead(from, from.face, CLEAR, 2)
    // The moment it leaves the post: it opens its wings there first
    const off = time + LEAVE * (1 - GONE_BY)
    // Where its lane will be by the time it is back up there: guessed, measured, and guessed again. It joins the
    // lane going the lane's way at the lane's speed, so nobody can tell where the one flight became the other.
    let seconds = 9
    for (let pass = 0; pass < 4; pass++) {
      const join = onLane(this.lane, off + seconds, newPose())
      const leg = { from: { x: clear.x, y: clear.y, z: clear.z, face: from.face }, to: { ...join, face: join.heading }, lead: [post, ahead(from, from.face, 1.6, 0.6)], tail: [] }
      this.setOut(this.way(leg), SPRING / SPEED, this.laneSpeed(off + seconds))
      // The last guess stands: it is there when the lane is, a shade faster or slower than it meant to be
      if (pass < 3) seconds = this.dur
      else this.dur = seconds
    }
    this.mode = 'up'
    this.visitIn = 45 + this.random() * 45
    this.route?.at(0, 0, this.pose)
  }

  dispose() {
    this.actor.dispose()
  }
}

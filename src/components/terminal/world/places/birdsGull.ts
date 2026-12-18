import * as THREE from 'three'
import { Actor, slices } from '../creatures/actor'
import { Route, newPose, onLane, rowing, type Lane, type Perch } from './birdsFlight'
import type { Head } from './birdsLook'
import { gullCry } from './birdsSound'

/** The model's one take, cut up: a full beat of the wings, and a stretch where they are held out */
const TAKES: Record<string, [number, number]> = { row: [0.05, 1.25], glide: [4, 6] }
export const gullClips = (take: THREE.AnimationClip) => slices(take, TAKES)

/** How much of the clip's beat is laid over the glide: the clip claps its wings together, which is too much for a gull crossing the sky */
const BEAT = 0.5
/** Metres a second on the way down to a post and back up from it */
const SPEED = 6.5
type Mode = 'soar' | 'down' | 'stand' | 'up'
/** What the one gull that comes down needs: where it may stand, and the standing bird it turns into while it does */
export type Visits = { stands: Perch[]; still: THREE.Object3D; head: Head }

const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a))
const ahead = (p: { x: number; y: number; z: number }, heading: number, far: number, up: number) => new THREE.Vector3(p.x + Math.sin(heading) * far, p.y + up, p.z + Math.cos(heading) * far)

/** One gull over the fjord: round and round its lane, rowing now and then, crying; one of them comes down to the pier */
export class Gull {
  readonly actor: Actor
  private readonly root: THREE.Object3D
  private readonly row: THREE.AnimationAction
  private readonly glide: THREE.AnimationAction
  private readonly pose = newPose()
  private mode: Mode = 'soar'
  private beat = 0
  private route: Route | null = null
  private t = 0
  private dur = 1
  private stand = 0
  private visitIn: number
  private cryIn: number
  private gaze = 0
  private gazeGoal = 0
  private gazeIn = 0
  private nod = 0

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
    const [row, glide] = ['row', 'glide'].map((name) => this.actor.mixer.clipAction(clips.find((c) => c.name === name) as THREE.AnimationClip))
    this.row = row.play()
    this.glide = glide.play()
    // Each bird in its own part of the beat, or the three row in step
    this.row.time = (seed * 0.37) % 1.2
    this.visitIn = 22 + random() * 20
    this.cryIn = 8 + seed * 9 + random() * 20
    if (visits) visits.still.visible = false
  }

  frame(dt: number, time: number, camera: THREE.Vector3) {
    if (this.mode === 'soar') {
      this.soar(dt, time)
      // One of them comes down to the pier now and then
      if (this.visits && (this.visitIn -= dt) < 0) this.comeDown(camera)
    } else if (this.mode === 'stand') this.standing(dt, time, camera)
    else this.between(dt, time)
    this.row.setEffectiveWeight(this.beat * BEAT)
    this.glide.setEffectiveWeight(1 - this.beat * BEAT)
    if (this.mode !== 'stand') this.actor.update(dt)
    this.cryIn -= dt
    if (this.cryIn < 0) {
      this.cryIn = 30 + this.random() * 50
      this.nod = this.mode === 'stand' ? 1 : 0
      gullCry(camera.distanceTo(this.mode === 'stand' && this.visits ? this.visits.still.position : this.root.position), 0.94 + (this.seed % 3) * 0.06)
    }
  }

  private place(lift = 0) {
    const pose = this.pose
    this.root.position.set(pose.x, pose.y, pose.z)
    this.root.rotation.set(-pose.pitch - lift, pose.heading, pose.bank)
  }

  private soar(dt: number, time: number) {
    const pose = onLane(this.lane, time, this.pose)
    this.beat = THREE.MathUtils.damp(this.beat, rowing(time, this.seed, pose.pitch) ? 1 : 0, 2.5, dt)
    this.place()
  }

  /** Picks a post nobody is standing by, and a way down to it that comes in over the water */
  private comeDown(camera: THREE.Vector3) {
    const { stands } = this.visits as Visits
    const free = stands.map((_, i) => i).filter((i) => Math.hypot(stands[i].x - camera.x, stands[i].z - camera.z) > 6)
    if (!free.length) {
      this.visitIn = 10
      return
    }
    this.stand = free[Math.floor(this.random() * free.length)]
    const [to, from] = [stands[this.stand], this.pose]
    const points = [new THREE.Vector3(from.x, from.y, from.z), ahead(from, from.heading, 5, -0.3)]
    const gate = ahead(to, to.face + Math.PI, 9, 2.6)
    points.push(new THREE.Vector3((points[1].x + gate.x) / 2, (from.y + gate.y) / 2 + 1, (points[1].z + gate.z) / 2), gate, ahead(to, to.face + Math.PI, 1.6, 0.5), new THREE.Vector3(to.x, to.y, to.z))
    this.route = new Route(points)
    // It starts at the speed it was soaring at and has none left when its feet touch
    this.dur = (2 * this.route.length) / SPEED
    this.t = 0
    this.mode = 'down'
  }

  /** On the way down or up: along the route, rowing hard near the post, nose up as it flares */
  private between(dt: number, time: number) {
    const route = this.route
    if (!route) return
    this.t += dt
    const u = Math.min(1, this.t / this.dur)
    const down = this.mode === 'down'
    const done = down ? 1 - (1 - u) * (1 - u) : u * u
    const speed = ((2 * route.length) / this.dur) * (down ? 1 - u : u)
    route.at(route.length * done, speed, this.pose)
    const close = down ? THREE.MathUtils.smoothstep(u, 0.72, 0.97) : 1 - THREE.MathUtils.smoothstep(u, 0.05, 0.5)
    this.beat = THREE.MathUtils.damp(this.beat, close > 0.1 || !down ? 1.6 : 0, 5, dt)
    this.place(close * 0.55)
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
    still.visible = true
    this.root.visible = false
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
    // Where its lane will be by the time it is back up there: guessed, measured, and guessed again
    let seconds = 9
    for (let pass = 0; pass < 3; pass++) {
      const [join, before] = [onLane(this.lane, time + seconds, newPose()), onLane(this.lane, time + seconds - 0.8, newPose())]
      this.route = new Route([new THREE.Vector3(from.x, from.y, from.z), ahead(from, from.face, 1.8, 0.7), ahead(from, from.face, 7, 3.2), new THREE.Vector3(before.x, before.y, before.z), new THREE.Vector3(join.x, join.y, join.z)])
      if (pass < 2) seconds = (2 * this.route.length) / SPEED
    }
    this.dur = seconds
    this.t = 0
    this.mode = 'up'
    this.visitIn = 45 + this.random() * 45
    still.visible = false
    this.root.visible = true
    this.pose.pitch = 0
  }

  dispose() {
    this.actor.dispose()
  }
}

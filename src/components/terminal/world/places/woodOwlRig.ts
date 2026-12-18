import * as THREE from 'three'
import { sceneStore } from '../../sceneStore'
import { liveContext, tone } from '../../../../utils/audio'
import { playRecording } from '../../../../utils/recordings'
import { playFx } from '../../../../utils/roomFx'
import type { Actor } from '../creatures/actor'
import type { Head } from './birdsLook'
import { handOver } from '../creatures/fade'
import type { Perch } from './woodLayout'
import { lerp } from './woodMesh'
import { clearWay, wayAt, type Crown, type Way } from './woodOwlWay'

type Phase = 'perch' | 'hoot' | 'open' | 'fly' | 'close'
type Events = { aloft: (up: boolean) => void; landed: (perch: number) => void }
/**
 * The owl as it sits (a scan, whose head the shader turns) and as it flies (a model with bones and one wingbeat).
 * `blend` shows so much (0..1) of the one and of the other, with the flying one's wings folded by `fold` (0..1).
 */
export type OwlBodies = { still: THREE.Object3D; head: Head; flying: Actor; beat: string; blend: (still: number, flying: number, fold: number) => void }

/**
 * Seconds on the branch as the bird that flies, either side of a flight. Landing: the wings fold and it tips upright
 * first, and only then does the sitting bird fill in, so both have the same outline while both are there. Leaving is
 * that backwards: the flying bird fills in folded, then opens its wings.
 */
const OPEN = 0.68
const CLOSE = 0.8
const FOLDS_IN = 0.44
const SWAPS_IN = 0.46
const UNFOLDS_FROM = 0.27
/** Before it goes it sinks on its legs and leans out over the branch, for this long, and springs up off them as the wings open */
const CROUCH = 0.3
const SINK = 0.035
const LEAN = 0.3
const SPRING = 0.05
/** Nose up as it comes in to land, and as upright as the flying bird can be held: how the sitting one sits */
const FLARE = -0.65
const UPRIGHT = -1.15
/** The flying model is drawn bigger than the scan and hangs from its middle: while it is both birds it is brought to the scan's size and lifted to stand where the scan stands */
const SITS_SIZE = 0.7
const SITS_UP = 0.13

const LEAVE_AFTER = 1.6
const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a))
const ease = (u: number) => u * u * (3 - 2 * u)
const clamp01 = (u: number) => Math.min(1, Math.max(0, u))

/** Hoo ... hoo-hooo */
function hoot() {
  if (!sceneStore.getState().sound) return
  const ctx = liveContext()
  if (!ctx) return
  if (playRecording('owlHoot', { gain: 0.12 })) return
  const now = ctx.currentTime
  ;[[0, 0.3, 400], [0.42, 0.3, 395], [0.85, 0.75, 385]].forEach(([at, duration, from]) => {
    tone(ctx, { type: 'sine', from, to: from * 0.8, at: now + at, duration, peak: 0.13 })
    tone(ctx, { type: 'triangle', from: from * 2, to: from * 1.6, at: now + at, duration, peak: 0.02 })
  })
}

/** The owl's behaviour: it watches, hoots when touched and flies to another perch */
export class OwlRig {
  readonly root = new THREE.Group()
  private readonly pivot = new THREE.Group()
  private phase: Phase = 'perch'
  private t = 0
  private dur = 2.6
  private to: number
  private readonly from = new THREE.Vector3()
  private fromYaw = 0
  private gaze = 0
  private gazeGoal = 0
  private gazeIn = 0
  private way: Way = { rise: 1.2, bow: 0 }
  private readonly next = new THREE.Vector3()
  private readonly shares: [number, number] = [0, 0]

  /** `crowns`: the trees it must not fly through */
  constructor(
    private readonly perches: Perch[],
    private at: number,
    private readonly events: Events,
    private readonly bodies: OwlBodies,
    private readonly crowns: readonly Crown[] = []
  ) {
    this.to = at
    const perch = perches[at]
    this.root.position.set(perch.x, perch.y, perch.z)
    this.root.rotation.y = perch.face
    this.pivot.add(bodies.still, bodies.flying.root)
    this.root.add(this.pivot)
    bodies.flying.root.rotation.order = 'YXZ'
    bodies.blend(1, 0, 1)
    bodies.flying.play(bodies.beat)
  }

  /** Touched: says so, then goes */
  greet() {
    if (this.phase !== 'perch') return
    this.phase = 'hoot'
    this.t = 0
    hoot()
  }

  frame(camera: THREE.Vector3, dt: number, time: number) {
    this.watch(camera, dt, time)
    if (this.phase === 'hoot') {
      this.t += dt
      this.hooting()
      if (this.t > LEAVE_AFTER) this.takeOff()
    } else if (this.phase === 'fly') {
      this.bodies.flying.update(dt)
      if (this.flight(dt)) this.land()
    } else if (this.phase === 'open' || this.phase === 'close') {
      this.bodies.flying.update(dt)
      this.swap(dt)
    }
  }

  /** An owl's eyes are fixed in its skull, so it looks with its whole head: round to the visitor, and from thing to thing when alone */
  private watch(camera: THREE.Vector3, dt: number, time: number) {
    const { head } = this.bodies
    const [dx, dz] = [camera.x - this.root.position.x, camera.z - this.root.position.z]
    this.gazeIn -= dt
    if (this.gazeIn < 0) {
      this.gazeIn = 1.5 + Math.random() * 3.5
      this.gazeGoal = (Math.random() - 0.5) * 3
    }
    const goal = Math.hypot(dx, dz) < 22 ? wrap(Math.atan2(dx, dz) - this.root.rotation.y) : this.gazeGoal
    // It turns its head a long way, but not all the way round
    this.gaze = THREE.MathUtils.damp(this.gaze, THREE.MathUtils.clamp(goal, -2.3, 2.3), 4.5, dt)
    head.uYaw.value = this.gaze
    if (this.phase !== 'hoot') head.uNod.value = Math.sin(time * 0.7) * 0.04
  }

  private hooting() {
    const pulse = [0, 0.42, 0.85].reduce((m, at) => Math.max(m, Math.sin(clamp01((this.t - at) / 0.4) * Math.PI)), 0)
    this.pivot.scale.setScalar(1 + 0.05 * pulse)
    this.bodies.head.uNod.value = 0.26 * pulse
    this.crouch(ease(clamp01((this.t - (LEAVE_AFTER - CROUCH)) / CROUCH)), 0)
  }

  /** Down on its legs and leaning out by `k` (0..1), and `up` (0..1..0) through the push that follows */
  private crouch(k: number, up: number) {
    this.pivot.position.y = -SINK * k + SPRING * up
    this.pivot.rotation.x = LEAN * k
  }

  /**
   * Between the bird that sits and the bird that flies, on the branch. The flying one is held as upright and as small
   * as the sitting one with its wings shut while it is both; the one thins out as the other fills in only then.
   */
  private swap(dt: number) {
    const opening = this.phase === 'open'
    const { flying } = this.bodies
    this.t += dt
    const [fold, sat, k] = opening ? this.unfolding() : this.folding()
    const [going, coming] = handOver(k, this.shares)
    // A wing that is shut does not beat
    flying.pace(1.4 * (1 - fold))
    if (opening) this.bodies.blend(going, coming, fold)
    else this.bodies.blend(coming, going, fold)
    flying.root.rotation.x = lerp(opening ? -0.12 : FLARE, UPRIGHT, sat)
    flying.root.scale.setScalar(lerp(1, SITS_SIZE, sat))
    flying.root.position.y = SITS_UP * sat
    if (this.t < (opening ? OPEN : CLOSE)) return
    this.t = 0
    this.crouch(0, 0)
    if (opening) this.phase = 'fly'
    else this.settle()
  }

  /** Landed: how far the wings are shut, how far it has drawn itself up to sit, and how far the swap has gone, each 0..1 */
  private folding(): [number, number, number] {
    return [ease(clamp01(this.t / FOLDS_IN)), ease(clamp01(this.t / (FOLDS_IN + 0.08))), clamp01((this.t - (CLOSE - SWAPS_IN)) / SWAPS_IN)]
  }

  /** Leaving: the same three, and its legs straighten under it as the wings come out */
  private unfolding(): [number, number, number] {
    const out = ease(clamp01((this.t - UNFOLDS_FROM) / (OPEN - UNFOLDS_FROM)))
    this.crouch(1 - ease(clamp01(this.t / 0.34)), Math.sin(out * Math.PI))
    return [1 - out, 1 - out, clamp01(this.t / 0.34)]
  }

  private takeOff() {
    const others = this.perches.map((_, i) => i).filter((i) => i !== this.at)
    this.to = others[Math.floor(Math.random() * others.length)]
    this.from.copy(this.root.position)
    this.fromYaw = this.root.rotation.y
    const [here, goal] = [this.perches[this.at], this.perches[this.to]]
    this.way = clearWay(here, goal, this.crowns, this.next)
    // Longer for a way that goes up and over or out and round
    this.dur = 2.2 + (Math.hypot(goal.x - here.x, goal.z - here.z) + Math.abs(this.way.bow)) * 0.07 + this.way.rise * 0.08
    this.phase = 'open'
    this.t = 0
    this.pivot.scale.setScalar(1)
    this.events.aloft(true)
    if (sceneStore.getState().sound) playFx('whoosh')
  }

  /** Drops off the branch, climbs clear of the trees, glides, flares to land. True when down. */
  private flight(dt: number): boolean {
    const [here, dest] = [this.perches[this.at], this.perches[this.to]]
    const { flying } = this.bodies
    this.t += dt
    const u = Math.min(1, this.t / this.dur)
    wayAt(here, dest, this.way, u, this.root.position)
    // It heads the way it is going, which is not straight at the other perch when it goes round a tree
    wayAt(here, dest, this.way, Math.min(1, u + 0.02), this.next)
    const heading = u < 0.98 ? Math.atan2(this.next.x - this.root.position.x, this.next.z - this.root.position.z) : Math.atan2(dest.x - here.x, dest.z - here.z)
    // It swings round to its way as it drops off the branch, and round to face out again as it flares
    const swung = this.fromYaw + wrap(heading - this.fromYaw) * ease(clamp01(u / 0.16))
    this.root.rotation.y = swung + wrap(dest.face - heading) * ease(clamp01((u - 0.82) / 0.18))
    // In the middle it glides: the beat is all but stopped while the wings are level
    const level = Math.abs(flying.progress - 0.36) < 0.06
    flying.pace(u > 0.4 && u < 0.62 && level ? 0.06 : 1.5)
    flying.root.rotation.x = u > 0.8 ? lerp(-0.1, FLARE, (u - 0.8) / 0.2) : -0.12 + Math.sin(u * Math.PI) * 0.1
    return u >= 1
  }

  /** Its feet are on the branch: from here it only folds its wings */
  private land() {
    const perch = this.perches[this.to]
    this.phase = 'close'
    this.t = 0
    this.at = this.to
    this.root.position.set(perch.x, perch.y, perch.z)
    this.root.rotation.y = perch.face
  }

  private settle() {
    this.phase = 'perch'
    this.bodies.blend(1, 0, 1)
    this.events.landed(this.at)
    this.events.aloft(false)
  }
}

import * as THREE from 'three'
import { sceneStore } from '../../sceneStore'
import { liveContext, tone } from '../../../../utils/audio'
import { playRecording } from '../../../../utils/recordings'
import { playFx } from '../../../../utils/roomFx'
import type { Actor } from '../creatures/actor'
import type { Head } from './birdsLook'
import type { Perch } from './woodLayout'
import { lerp } from './woodMesh'

type Phase = 'perch' | 'hoot' | 'fly'
type Events = { aloft: (up: boolean) => void; landed: (perch: number) => void }
/** The owl as it sits (a scan, whose head the shader turns) and as it flies (a model with bones and one wingbeat) */
export type OwlBodies = { still: THREE.Object3D; head: Head; flying: Actor; beat: string }

const LEAVE_AFTER = 1.45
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

  constructor(
    private readonly perches: Perch[],
    private at: number,
    private readonly events: Events,
    private readonly bodies: OwlBodies
  ) {
    this.to = at
    const perch = perches[at]
    this.root.position.set(perch.x, perch.y, perch.z)
    this.root.rotation.y = perch.face
    this.pivot.add(bodies.still, bodies.flying.root)
    this.root.add(this.pivot)
    bodies.flying.root.visible = false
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
  }

  /** The sitting bird for the flying one, or back */
  private spread(open: boolean) {
    this.bodies.still.visible = !open
    this.bodies.flying.root.visible = open
  }

  private takeOff() {
    const others = this.perches.map((_, i) => i).filter((i) => i !== this.at)
    this.to = others[Math.floor(Math.random() * others.length)]
    this.from.copy(this.root.position)
    this.fromYaw = this.root.rotation.y
    const goal = this.perches[this.to]
    this.dur = 2.2 + Math.hypot(goal.x - this.from.x, goal.z - this.from.z) * 0.07
    this.phase = 'fly'
    this.t = 0
    this.pivot.scale.setScalar(1)
    this.spread(true)
    this.events.aloft(true)
    if (sceneStore.getState().sound) playFx('whoosh')
  }

  /** Drops off the branch, climbs, glides, flares to land. True when down. */
  private flight(dt: number): boolean {
    const dest = this.perches[this.to]
    const { flying } = this.bodies
    this.t += dt
    const u = Math.min(1, this.t / this.dur)
    const e = ease(u)
    const [dx, dz] = [dest.x - this.from.x, dest.z - this.from.z]
    const arch = Math.sin(Math.PI * u) * (1.2 + Math.hypot(dx, dz) * 0.05) - Math.sin(Math.min(1, u * 5) * Math.PI) * 0.45
    this.root.position.set(lerp(this.from.x, dest.x, e), lerp(this.from.y, dest.y, e) + arch, lerp(this.from.z, dest.z, e))
    const heading = Math.atan2(dx, dz)
    // It swings round to its way as it drops off the branch, and round to face out again as it flares
    const swung = this.fromYaw + wrap(heading - this.fromYaw) * ease(clamp01(u / 0.16))
    this.root.rotation.y = swung + wrap(dest.face - heading) * ease(clamp01((u - 0.82) / 0.18))
    // In the middle it glides: the beat is all but stopped while the wings are level
    const level = Math.abs(flying.progress - 0.36) < 0.06
    flying.pace(u > 0.4 && u < 0.62 && level ? 0.06 : 1.5)
    this.pivot.rotation.x = u > 0.8 ? lerp(-0.1, -0.65, (u - 0.8) / 0.2) : -0.12 + Math.sin(u * Math.PI) * 0.1
    return u >= 1
  }

  private land() {
    const perch = this.perches[this.to]
    this.phase = 'perch'
    this.at = this.to
    this.root.position.set(perch.x, perch.y, perch.z)
    this.root.rotation.y = perch.face
    this.pivot.rotation.set(0, 0, 0)
    this.spread(false)
    this.events.landed(this.to)
    this.events.aloft(false)
  }
}

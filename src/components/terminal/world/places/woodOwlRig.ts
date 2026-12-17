import * as THREE from 'three'
import { sceneStore } from '../../sceneStore'
import { liveContext, tone } from '../../../../utils/audio'
import { playFx } from '../../../../utils/roomFx'
import type { Perch } from './woodLayout'
import { lerp } from './woodMesh'

type Phase = 'perch' | 'hoot' | 'fly'
export type OwlPart = 'root' | 'pivot' | 'head' | 'eyes' | 'wingL' | 'wingR'
type Events = { aloft: (up: boolean) => void; landed: (perch: number) => void }

const LEAVE_AFTER = 1.45
const BLINK = 0.2
const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a))
const ease = (u: number) => u * u * (3 - 2 * u)
const clamp01 = (u: number) => Math.min(1, Math.max(0, u))

/** Hoo ... hoo-hooo */
function hoot() {
  if (!sceneStore.getState().sound) return
  const ctx = liveContext()
  if (!ctx) return
  const now = ctx.currentTime
  ;[[0, 0.3, 400], [0.42, 0.3, 395], [0.85, 0.75, 385]].forEach(([at, duration, from]) => {
    tone(ctx, { type: 'sine', from, to: from * 0.8, at: now + at, duration, peak: 0.13 })
    tone(ctx, { type: 'triangle', from: from * 2, to: from * 1.6, at: now + at, duration, peak: 0.02 })
  })
}

/** The owl's behaviour: it watches, blinks, hoots when touched and flies to another perch. Drawn by the component that binds its parts. */
export class OwlRig {
  private phase: Phase = 'perch'
  private t = 0
  private dur = 2.6
  private to: number
  private readonly from = new THREE.Vector3()
  private blinkIn = 2
  private blinking = 0
  private gaze = 0
  private tilt = 0
  private readonly parts: Partial<Record<OwlPart, THREE.Object3D | null>> = {}

  constructor(
    private readonly perches: Perch[],
    private at: number,
    private readonly events: Events
  ) {
    this.to = at
  }

  bind(name: OwlPart, object: THREE.Object3D | null) {
    this.parts[name] = object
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
    } else if (this.phase === 'fly' && this.flight(dt)) this.land()
  }

  private watch(camera: THREE.Vector3, dt: number, time: number) {
    const { root, head, eyes } = this.parts
    if (!root || !head || !eyes) return
    const [dx, dz] = [camera.x - root.position.x, camera.z - root.position.z]
    const near = Math.hypot(dx, dz) < 22
    const goal = near ? wrap(Math.atan2(dx, dz) - root.rotation.y) : Math.sin(time * 0.35) * 0.9
    // An owl turns its head a long way, but not all the way round
    this.gaze = THREE.MathUtils.damp(this.gaze, THREE.MathUtils.clamp(goal, -2.5, 2.5), 3, dt)
    this.tilt = THREE.MathUtils.damp(this.tilt, near ? Math.sin(time * 0.7) * 0.12 : 0, 2, dt)
    head.rotation.set(this.phase === 'hoot' ? head.rotation.x : 0, this.gaze, this.tilt)
    this.blinkIn -= dt
    if (this.blinkIn < 0) {
      this.blinking = BLINK
      this.blinkIn = 1.8 + Math.random() * 4.5
    }
    this.blinking = Math.max(0, this.blinking - dt)
    eyes.scale.y = this.blinking > 0 ? 1 - 0.93 * Math.sin((1 - this.blinking / BLINK) * Math.PI) : 1
  }

  private hooting() {
    const { pivot, head } = this.parts
    if (!pivot || !head) return
    const pulse = [0, 0.42, 0.85].reduce((m, at) => Math.max(m, Math.sin(clamp01((this.t - at) / 0.4) * Math.PI)), 0)
    pivot.scale.setScalar(1 + 0.07 * pulse)
    head.rotation.x = 0.28 * pulse
  }

  private setWings(open: boolean) {
    const { wingL, wingR } = this.parts
    if (wingL) wingL.visible = open
    if (wingR) wingR.visible = open
  }

  private takeOff() {
    const { root, pivot, head } = this.parts
    if (!root) return
    const others = this.perches.map((_, i) => i).filter((i) => i !== this.at)
    this.to = others[Math.floor(Math.random() * others.length)]
    this.from.copy(root.position)
    const goal = this.perches[this.to]
    this.dur = 2.2 + Math.hypot(goal.x - root.position.x, goal.z - root.position.z) * 0.07
    this.phase = 'fly'
    this.t = 0
    pivot?.scale.setScalar(1)
    if (head) head.rotation.x = 0
    this.setWings(true)
    this.events.aloft(true)
    if (sceneStore.getState().sound) playFx('whoosh')
  }

  /** Drops off the branch, climbs, glides, flares to land. True when down. */
  private flight(dt: number): boolean {
    const { root, pivot, wingL, wingR } = this.parts
    const dest = this.perches[this.to]
    if (!root || !pivot) return false
    this.t += dt
    const u = Math.min(1, this.t / this.dur)
    const e = ease(u)
    const [dx, dz] = [dest.x - this.from.x, dest.z - this.from.z]
    const arch = Math.sin(Math.PI * u) * (1.2 + Math.hypot(dx, dz) * 0.05) - Math.sin(Math.min(1, u * 5) * Math.PI) * 0.45
    root.position.set(lerp(this.from.x, dest.x, e), lerp(this.from.y, dest.y, e) + arch, lerp(this.from.z, dest.z, e))
    const heading = Math.atan2(dx, dz)
    root.rotation.y = heading + wrap(dest.face - heading) * ease(clamp01((u - 0.82) / 0.18))
    const glide = u > 0.4 && u < 0.62
    const beat = Math.sin(this.t * (glide ? 5 : 15)) * (glide ? 0.25 : 0.95) + (glide ? 0.2 : 0.1)
    wingL?.rotation.set(0, 0, beat)
    wingR?.rotation.set(0, 0, beat)
    pivot.rotation.x = u > 0.8 ? lerp(-0.1, -0.65, (u - 0.8) / 0.2) : -0.12 + Math.sin(u * Math.PI) * 0.1
    return u >= 1
  }

  private land() {
    const { root, pivot } = this.parts
    const perch = this.perches[this.to]
    this.phase = 'perch'
    this.at = this.to
    root?.position.set(perch.x, perch.y, perch.z)
    if (root) root.rotation.y = perch.face
    pivot?.rotation.set(0, 0, 0)
    this.setWings(false)
    this.events.landed(this.to)
    this.events.aloft(false)
  }
}

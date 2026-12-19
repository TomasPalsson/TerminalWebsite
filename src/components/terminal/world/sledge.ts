import * as THREE from 'three'
import { clampToWorld } from './colliders'
import { PLACES, groundAt, slopeAt } from './terrain'

const GRAVITY = 9.8
/** Snow on runners: a little always, more with speed */
const DRAG = { still: 0.42, air: 0.011 } as const
const STEER = 1.5
/** Where the sledge waits at the top of the hill, pointing down towards the lake */
export const SLEDGE_TOP = { x: PLACES.sledhill.x + 6, z: PLACES.sledhill.z + 1, yaw: Math.atan2(-(PLACES.lake.x - PLACES.sledhill.x), -(PLACES.lake.z - PLACES.sledhill.z)) }
/** A push off at the top */
export const PUSH = 2.4
/** Slower than this, it has stopped */
const STOPPED = 0.35

/** A sledge on the snow: which way it points, how fast it goes, and gravity */
export class Sledge {
  speed = PUSH
  /** Height above the snow while it flies over a crest */
  air = 0
  private rise = 0
  private before = new THREE.Vector3()
  private at = new THREE.Vector3()

  constructor(public x: number, public z: number, public yaw: number) {}

  get height() {
    return groundAt(this.x, this.z) + this.air
  }

  /** `steer` is -1 left … 1 right, `brake` true with the heels down. Returns false once it has come to rest. */
  step(dt: number, steer: number, brake = false): boolean {
    const [dx, dz] = slopeAt(this.x, this.z)
    const [hx, hz] = [-Math.sin(this.yaw), -Math.cos(this.yaw)]
    const along = dx * hx + dz * hz
    const across = dx * -hz + dz * hx
    const grounded = this.air <= 0
    if (grounded) {
      this.speed += (-GRAVITY * along - DRAG.still - (brake ? 5 : 0)) * dt
      // Slides off a side slope, turning downhill
      this.yaw -= steer * STEER * dt * Math.min(1, this.speed / 4)
      this.yaw += across * 0.5 * dt * Math.min(1, this.speed / 5)
    }
    this.speed = Math.max(0, this.speed - DRAG.air * this.speed * this.speed * dt)
    const was = groundAt(this.x, this.z)
    this.before.set(this.x, 0, this.z)
    this.at.set(this.x - Math.sin(this.yaw) * this.speed * dt, 0, this.z - Math.cos(this.yaw) * this.speed * dt)
    const wish = this.at.clone()
    clampToWorld(this.at, this.before)
    // Into a tree, a fence or the sea
    if (wish.distanceTo(this.at) > 0.02) this.speed *= 0.4
    this.x = this.at.x
    this.z = this.at.z
    this.fly(was, dt)
    return this.speed > STOPPED || !grounded
  }

  /** The ground can fall away faster than the sledge does */
  private fly(was: number, dt: number) {
    const now = groundAt(this.x, this.z)
    const climb = (now - was) / Math.max(dt, 1e-4)
    if (this.air > 0) {
      this.rise -= GRAVITY * dt
      this.air = Math.max(0, this.air + this.rise * dt - (now - was))
      return
    }
    if (climb < this.rise - 2.2 && this.speed > 6) this.air = 0.01
    else this.rise = climb
  }
}

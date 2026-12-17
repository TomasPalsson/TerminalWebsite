import * as THREE from 'three'
import { lerp, smooth } from './woodMesh'
import type { Powder } from './woodPowder'

/** A spruce whose snow can be knocked off: which instance of which mesh it is, and where it stands */
export type ShakeTarget = { attr: THREE.InstancedBufferAttribute; index: number; x: number; z: number; height: number; reach: number }
/** Any spruce, for the small falls of snow that happen by themselves */
export type Crown = { x: number; z: number; height: number; reach: number }

/** Most of the load comes off; what is left is the snow that clings */
const GONE = 0.82
const FALLS = 1.1
const REGROW = 160

type State = { t: number; rock: number; gone: number; from: number }

/** Drives the shaking of a few trees and the snow that comes off them */
export class Shaker {
  private readonly states: State[]
  private readonly active = new Set<number>()
  private readonly touched = new Set<THREE.InstancedBufferAttribute>()
  private nextDrop = 3

  constructor(
    private readonly targets: ShakeTarget[],
    private readonly crowns: Crown[],
    private readonly powder: Powder
  ) {
    this.states = targets.map(() => ({ t: 99, rock: 0, gone: 0, from: 0 }))
  }

  shake(i: number) {
    const [s, tree] = [this.states[i], this.targets[i]]
    const left = 1 - s.gone / GONE
    s.t = 0
    s.from = s.gone
    s.rock = 1
    this.active.add(i)
    this.powder.burst(tree.x, tree.z, tree.height * 0.18, tree.height * 0.82, tree.reach, Math.round(40 + 140 * left))
  }

  step(dt: number, time: number, camera: THREE.Vector3) {
    this.active.forEach((i) => this.advance(i, dt))
    this.touched.forEach((attr) => {
      attr.needsUpdate = true
    })
    this.touched.clear()
    this.nextDrop -= dt
    if (this.nextDrop < 0) this.drizzle(camera, time)
  }

  private advance(i: number, dt: number) {
    const [s, { attr, index }] = [this.states[i], this.targets[i]]
    s.t += dt
    s.rock = s.t < 2.5 ? Math.exp(-2.1 * s.t) : 0
    s.gone = s.t < FALLS ? lerp(s.from, GONE, smooth(0, FALLS, s.t)) : Math.max(0, s.gone - (GONE * dt) / REGROW)
    attr.setXY(index, s.rock, s.gone)
    this.touched.add(attr)
    if (s.t > 2.5 && s.gone <= 0) this.active.delete(i)
  }

  /** Now and then a little slides off a bough nearby, to show the trees are loaded and the night is not still */
  private drizzle(camera: THREE.Vector3, time: number) {
    this.nextDrop = 2.5 + ((time * 7.31) % 1) * 4
    for (let tries = 0; tries < 8; tries++) {
      const c = this.crowns[Math.floor(Math.random() * this.crowns.length)]
      if (!c || Math.hypot(c.x - camera.x, c.z - camera.z) > 20) continue
      this.powder.burst(c.x, c.z, c.height * 0.25, c.height * 0.7, c.reach * 0.9, 14)
      return
    }
  }
}

import * as THREE from 'three'
import { describe, expect, it } from 'vitest'
import type { Actor } from '../creatures/actor'
import { OwlRig, type OwlBodies } from './woodOwlRig'

const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a))
const PERCHES = [
  { x: 0, y: 3, z: 0, face: 2.4 },
  { x: 14, y: 5, z: -9, face: -1.2 },
]

function owl() {
  const flying = { root: new THREE.Group(), progress: 0, play: () => flying, pace: () => flying, update: () => undefined }
  const bodies: OwlBodies = { still: new THREE.Group(), head: { uYaw: { value: 0 }, uNod: { value: 0 } }, flying: flying as unknown as Actor, beat: 'fly' }
  const seen = { landed: -1 }
  const rig = new OwlRig(PERCHES, 0, { aloft: () => undefined, landed: (perch) => (seen.landed = perch) }, bodies)
  return { rig, bodies, seen }
}

describe('the owl between two trees', () => {
  it('hoots, changes into the bird that flies, and is the sitting one again on the other perch', () => {
    const { rig, bodies, seen } = owl()
    const eye = new THREE.Vector3(40, 0, 40)
    rig.greet()
    for (let i = 0; i < 60; i++) rig.frame(eye, 0.03, i * 0.03)
    expect(bodies.flying.root.visible).toBe(true)
    expect(bodies.still.visible).toBe(false)
    for (let i = 0; i < 200; i++) rig.frame(eye, 0.03, i * 0.03)
    expect(seen.landed).toBe(1)
    expect(bodies.still.visible).toBe(true)
    expect(rig.root.position.toArray()).toEqual([14, 5, -9])
    expect(rig.root.rotation.y).toBeCloseTo(-1.2, 6)
  })

  it('never jumps round: not as it leaves the branch, in the air, or as it comes down', () => {
    const { rig, seen } = owl()
    const eye = new THREE.Vector3(40, 0, 40)
    rig.greet()
    let [was, most, far] = [rig.root.rotation.y, 0, 0]
    const at = rig.root.position.clone()
    for (let i = 0; i < 260 && seen.landed < 0; i++) {
      rig.frame(eye, 0.03, i * 0.03)
      most = Math.max(most, Math.abs(wrap(rig.root.rotation.y - was)))
      far = Math.max(far, rig.root.position.distanceTo(at))
      was = rig.root.rotation.y
      at.copy(rig.root.position)
    }
    expect(seen.landed).toBe(1)
    expect(most).toBeLessThan(0.35)
    expect(far).toBeLessThan(0.4)
  })
})

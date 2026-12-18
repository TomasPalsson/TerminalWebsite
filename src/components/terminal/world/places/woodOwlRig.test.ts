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
  const shown: [number, number, number][] = []
  const still = new THREE.Group()
  const blend = (sitting: number, onTheWing: number, fold: number) => {
    still.visible = sitting > 0
    flying.root.visible = onTheWing > 0
    shown.push([sitting, onTheWing, fold])
  }
  const bodies: OwlBodies = { still, head: { uYaw: { value: 0 }, uNod: { value: 0 } }, flying: flying as unknown as Actor, beat: 'fly', blend }
  const seen = { landed: -1 }
  const rig = new OwlRig(PERCHES, 0, { aloft: () => undefined, landed: (perch) => (seen.landed = perch) }, bodies)
  return { rig, bodies, seen, shown }
}

describe('the owl between two trees', () => {
  it('hoots, changes into the bird that flies, and is the sitting one again on the other perch', () => {
    const { rig, bodies, seen } = owl()
    const eye = new THREE.Vector3(40, 0, 40)
    rig.greet()
    for (let i = 0; i < 76; i++) rig.frame(eye, 0.03, i * 0.03)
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

  it('changes from the one bird into the other over several frames, never between two, and tips up to sit as it folds its wings', () => {
    const { rig, bodies, seen, shown } = owl()
    const eye = new THREE.Vector3(40, 0, 40)
    rig.greet()
    let [pitch, seenBefore, jolt] = [0, false, 0]
    for (let i = 0; i < 400 && seen.landed < 0; i++) {
      rig.frame(eye, 1 / 60, i / 60)
      if (seenBefore && bodies.flying.root.visible) jolt = Math.max(jolt, Math.abs(bodies.flying.root.rotation.x - pitch))
      ;[pitch, seenBefore] = [bodies.flying.root.rotation.x, bodies.flying.root.visible]
    }
    expect(seen.landed).toBe(1)
    // Frames on which something of both birds is there: a fifth of a second and more at either end
    const both = shown.filter(([sitting, onTheWing]) => sitting > 0 && onTheWing > 0)
    expect(both.length).toBeGreaterThan(24)
    for (let i = 1; i < shown.length; i++) {
      expect(Math.abs(shown[i][0] - shown[i - 1][0])).toBeLessThan(0.2)
      expect(Math.abs(shown[i][1] - shown[i - 1][1])).toBeLessThan(0.2)
      expect(Math.abs(shown[i][2] - shown[i - 1][2])).toBeLessThan(0.2)
    }
    expect(shown.at(-1)).toEqual([1, 0, 1])
    expect(jolt).toBeLessThan(0.12)
  })

  it('has its wings shut whenever the sitting bird shows, and sinks on its legs before it goes', () => {
    const { rig, seen, shown } = owl()
    const eye = new THREE.Vector3(40, 0, 40)
    const pivot = rig.root.children[0]
    rig.greet()
    let [lowest, highest] = [0, 0]
    for (let i = 0; i < 700 && seen.landed < 0; i++) {
      rig.frame(eye, 1 / 60, i / 60)
      lowest = Math.min(lowest, pivot.position.y)
      highest = Math.max(highest, pivot.position.y)
    }
    expect(seen.landed).toBe(1)
    // Both birds at once: only with the wings (all but) folded away, leaving and landing
    for (const [sitting, , fold] of shown) if (sitting > 0.05) expect(fold).toBeGreaterThan(0.9)
    // And in between the wings are right out
    expect(Math.min(...shown.map(([, , fold]) => fold))).toBe(0)
    expect(lowest).toBeLessThan(-0.03)
    expect(highest).toBeGreaterThan(0.03)
    expect(pivot.position.y).toBe(0)
    expect(pivot.rotation.x).toBe(0)
  })
})

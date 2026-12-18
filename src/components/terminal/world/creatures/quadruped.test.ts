import * as THREE from 'three'
import { describe, expect, it } from 'vitest'
import { boneNamed, legAt, legBeats, turnAbout } from './quadruped'

describe('a leg through its step', () => {
  it('pushes back on the ground and comes forward through the air', () => {
    expect(legAt(0)).toEqual({ swing: 1, lift: 0 })
    expect(legAt(0.3).swing).toBeCloseTo(0, 5)
    expect(legAt(0.59).lift).toBe(0)
    expect(legAt(0.8).lift).toBeCloseTo(1, 5)
    expect(legAt(0.8).swing).toBeCloseTo(0, 5)
    expect(legAt(0.999).swing).toBeCloseTo(1, 2)
  })

  it('is the same every time round, and never jumps', () => {
    expect(legAt(2.3).swing).toBeCloseTo(legAt(0.3).swing, 9)
    for (let p = 0; p < 1; p += 0.01) expect(Math.abs(legAt(p + 0.01).swing - legAt(p).swing)).toBeLessThan(0.12)
  })
})

describe('the order of the feet', () => {
  it('is four separate beats at a walk and two pairs of diagonals at a trot', () => {
    expect(new Set(legBeats(0)).size).toBe(4)
    const [lf, rf, lh, rh] = legBeats(1).map((b) => b % 1)
    expect(lf).toBeCloseTo(rh, 5)
    expect(rf).toBeCloseTo(lh, 5)
    expect(Math.abs(lf - rf)).toBeCloseTo(0.5, 5)
  })

  it('is hind feet together and then fore feet together at a gallop', () => {
    const [lf, rf, lh, rh] = legBeats(1, 1)
    expect(Math.abs(lh - rh)).toBeLessThan(0.2)
    expect(Math.abs(lf - rf)).toBeLessThan(0.2)
    expect(lf - lh).toBeGreaterThan(0.4)
  })
})

describe('turning a bone about an axis of the world', () => {
  it('turns about that axis whichever way the parent is turned', () => {
    const parent = new THREE.Group()
    parent.rotation.set(0.4, 1.1, -0.7)
    const bone = new THREE.Bone()
    bone.name = 'L_knee_jnt12'
    const tip = new THREE.Object3D()
    tip.position.set(0, -1, 0)
    parent.add(bone)
    bone.add(tip)
    const before = tip.getWorldPosition(new THREE.Vector3())
    turnAbout(bone, new THREE.Vector3(1, 0, 0), 0.5)
    const after = tip.getWorldPosition(new THREE.Vector3())
    const expected = before.clone().applyAxisAngle(new THREE.Vector3(1, 0, 0), 0.5)
    expect(after.distanceTo(expected)).toBeLessThan(1e-6)
    expect(boneNamed(parent, 'L_knee')).toBe(bone)
    expect(boneNamed(parent, 'R_knee')).toBeUndefined()
  })
})

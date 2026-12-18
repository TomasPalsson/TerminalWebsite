import * as THREE from 'three'
import { describe, expect, it } from 'vitest'
import { arcRise, boneNamed, dutyFor, hangOf, legAt, legBeats, reachFor, shiftUp, swingTo, turnAbout } from './quadruped'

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

describe('feet that keep their ground', () => {
  it('swings the leg as far as carries a planted foot back by the ground the body covers meanwhile', () => {
    for (const stride of [0.4, 0.9, 1.6]) {
      const duty = dutyFor(stride, 0.33, 0.5)
      const reach = reachFor(stride, duty, 0.33)
      expect(2 * 0.33 * Math.sin(reach)).toBeCloseTo(stride * duty, 9)
      expect(reach).toBeLessThanOrEqual(0.5 + 1e-9)
    }
  })

  it('has the feet down for less of a long stride, and never for more than a walk has them', () => {
    expect(dutyFor(0.3, 0.33)).toBeCloseTo(legAtDuty(), 2)
    expect(dutyFor(1.6, 0.33)).toBeLessThan(dutyFor(0.9, 0.33))
  })

  it('carries the foot back at an even pace, and lifts it only once its share of the step is over', () => {
    const [reach, duty] = [0.5, 0.4]
    const at = [0.1, 0.2, 0.3].map((p) => Math.sin(swingTo(legAt(p, duty).swing, reach)))
    expect(at[0] - at[1]).toBeCloseTo(at[1] - at[2], 9)
    expect(legAt(0.39, duty).lift).toBe(0)
    expect(legAt(0.7, duty).lift).toBeCloseTo(1, 6)
  })
})

describe('a leg let down by what its swing lifts the paw', () => {
  it('moves a joint straight up in the world however its parents lie', () => {
    const [root, parent, bone] = [new THREE.Group(), new THREE.Group(), new THREE.Group()]
    root.rotation.set(0.4, 1.1, -0.3)
    root.scale.setScalar(0.5)
    parent.rotation.set(-1, 0.2, 0.7)
    parent.position.set(1, 2, 3)
    bone.position.set(0.2, -0.1, 0.4)
    root.add(parent)
    parent.add(bone)
    root.updateMatrixWorld(true)
    const before = bone.getWorldPosition(new THREE.Vector3())
    shiftUp(bone, -0.03)
    const after = bone.getWorldPosition(new THREE.Vector3())
    expect(after.x).toBeCloseTo(before.x, 6)
    expect(after.z).toBeCloseTo(before.z, 6)
    expect(after.y).toBeCloseTo(before.y - 0.03, 6)
  })

  it('keeps the paw of a swung leg level when the top is let down by the rise of its arc, wherever the paw hangs', () => {
    for (const ahead of [0, 0.08, -0.05]) {
      const [top, paw] = [new THREE.Group(), new THREE.Group()]
      paw.position.set(0, -0.3, ahead)
      top.add(paw)
      new THREE.Group().add(top)
      top.parent?.updateMatrixWorld(true)
      const hang = hangOf(top, paw, 0, 1, { drop: 0, ahead: 0 })
      expect(hang.drop).toBeCloseTo(0.3, 9)
      expect(hang.ahead).toBeCloseTo(ahead, 9)
      for (const turn of [-0.45, -0.2, 0, 0.3, 0.48]) {
        top.position.set(0, 0, 0)
        // Swung back by `turn` about the axis across the body, as the bodies do it
        top.rotation.x = -turn
        top.parent?.updateMatrixWorld(true)
        shiftUp(top, -arcRise(hang, turn))
        expect(paw.getWorldPosition(new THREE.Vector3()).y).toBeCloseTo(-0.3, 6)
      }
    }
  })
})

/** The share of a step a walking foot is down for: what a short stride gets */
function legAtDuty(): number {
  let down = 0
  for (let i = 0; i < 1000; i++) if (legAt(i / 1000).lift === 0) down++
  return down / 1000
}

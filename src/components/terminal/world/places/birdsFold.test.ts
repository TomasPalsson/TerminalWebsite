import * as THREE from 'three'
import { describe, expect, it } from 'vitest'
import { Fold, GULL_WING, OWL_WING, chordOf, turned, type WingJoint } from './birdsFold'

/** A bird drawn with its wings straight out: shoulder, elbow, wrist and tip along x, 0.2 m apart, on either side */
function bird() {
  const root = new THREE.Group()
  const make = (side: number, tag: string) => {
    const bones = ['shoulder', 'elbow', 'wrist', 'tip'].map((name) => Object.assign(new THREE.Bone(), { name: `${name}${tag}` }))
    bones.forEach((bone, i) => {
      bone.position.set(i === 0 ? side * 0.1 : side * 0.2, 0, 0)
      if (i) bones[i - 1].add(bone)
    })
    root.add(bones[0])
    return bones
  }
  return { root, left: make(1, 'L'), right: make(-1, 'R') }
}
const WING: WingJoint[] = [
  { left: 'shoulderL', right: 'shoulderR', turns: [['y', 1.4]] },
  { left: 'elbowL', right: 'elbowR', turns: [['y', -1.4]], narrow: 0.5 },
  { left: 'wristL', right: 'wristR', turns: [['y', 1.5]] },
]
const where = (bone: THREE.Object3D) => {
  bone.updateWorldMatrix(true, false)
  return bone.getWorldPosition(new THREE.Vector3())
}

describe('folding a wing by its joints', () => {
  it('mirrors a turn for the right wing: the same about x, the other way about y and z', () => {
    const v = new THREE.Vector3(1, 0, 0).applyQuaternion(turned([['y', 1.2], ['z', -0.5]], false))
    const w = new THREE.Vector3(-1, 0, 0).applyQuaternion(turned([['y', 1.2], ['z', -0.5]], true))
    expect(w.x).toBeCloseTo(-v.x, 6)
    expect(w.y).toBeCloseTo(v.y, 6)
    expect(w.z).toBeCloseTo(v.z, 6)
  })

  it('lays the upper arm back, the forearm forward and the hand back again, the same on both sides, and no bone any shorter', () => {
    const { root, left, right } = bird()
    const fold = new Fold(root, WING)
    expect(fold.size).toBe(6)
    const span = where(left[3]).x - where(right[3]).x
    fold.apply(1)
    const [s, e, w, t] = left.map(where)
    expect(e.z).toBeLessThan(s.z - 0.15)
    expect(w.z).toBeGreaterThan(e.z + 0.15)
    expect(t.z).toBeLessThan(w.z - 0.15)
    for (const [a, b] of [[s, e], [e, w]]) expect(a.distanceTo(b)).toBeCloseTo(0.2, 5)
    // Tucked: tip to tip is a fraction of the spread wings
    expect(where(left[3]).x - where(right[3]).x).toBeLessThan(span * 0.35)
    left.forEach((bone, i) => {
      const [l, r] = [where(bone), where(right[i])]
      expect(r.x).toBeCloseTo(-l.x, 5)
      expect(r.z).toBeCloseTo(l.z, 5)
    })
  })

  it('folds from where the clip has the bones, and not twice when the clip has not moved them since', () => {
    const { root, left } = bird()
    const fold = new Fold(root, WING)
    fold.apply(0.5)
    const once = left[0].quaternion.clone()
    fold.apply(0.5)
    expect(left[0].quaternion.angleTo(once)).toBeLessThan(1e-6)
    fold.apply(0)
    expect(left[0].quaternion.angleTo(new THREE.Quaternion())).toBeLessThan(1e-6)
    // A beat of the wing: half folded is half way from there, shut is shut whatever the beat
    const beat = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 0, 1), 0.6)
    left[0].quaternion.copy(beat)
    fold.apply(1)
    const shut = left[0].quaternion.clone()
    left[0].quaternion.copy(new THREE.Quaternion())
    fold.apply(1)
    expect(left[0].quaternion.angleTo(shut)).toBeLessThan(1e-6)
  })

  it('draws what hangs from a bone narrower front to back as it folds, and as wide as ever when open', () => {
    const { root, left } = bird()
    const fold = new Fold(root, WING)
    fold.apply(1)
    expect(left[1].scale.toArray()).toEqual([1, 1, 0.5])
    expect(left[0].scale.toArray()).toEqual([1, 1, 1])
    fold.apply(0)
    expect(left[1].scale.toArray()).toEqual([1, 1, 1])
    // A bone that lies in the model with its own y front to back
    expect(chordOf(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), -Math.PI / 2))).toBe('y')
  })

  it('has a wing for the owl and one for the gull, shoulder first, each bone on both sides', () => {
    for (const wing of [OWL_WING, GULL_WING]) {
      expect(wing.length).toBeGreaterThanOrEqual(3)
      for (const joint of wing) expect(joint.left).not.toBe(joint.right)
    }
  })
})

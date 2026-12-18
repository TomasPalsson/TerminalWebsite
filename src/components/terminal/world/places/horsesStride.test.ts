import * as THREE from 'three'
import { describe, expect, it } from 'vitest'
import { Stride } from './horsesStride'

const LEG = 1

/** A horse of four straight legs with the model's bone names, each lying askew on its parent as exported bones do */
function horse(heading = 0) {
  const root = new THREE.Group()
  root.rotation.y = heading
  const body = new THREE.Bone()
  body.name = 'spine001_00'
  body.position.y = LEG
  root.add(body)
  const legs = [['shoulderL_016', 'f_hoofL_021', 0.5], ['shoulderR_022', 'f_hoofR_027', 0.5], ['thighL_029', 'r_hoofL_033', -0.5], ['thighR_035', 'r_hoofR_039', -0.5]].map(([top, hoof, z], i) => {
    const [a, b, end] = [new THREE.Bone(), new THREE.Bone(), new THREE.Bone()]
    a.name = top as string
    b.name = hoof as string
    end.name = `${hoof}_end`
    a.position.set(i % 2 ? -0.15 : 0.15, 0, z as number)
    const lie = new THREE.Quaternion().setFromEuler(new THREE.Euler(0.3 * i, 1.2 + i, -0.5))
    a.quaternion.copy(lie)
    b.position.copy(new THREE.Vector3(0, -LEG, 0).applyQuaternion(lie.clone().invert()))
    body.add(a)
    a.add(b)
    b.add(end)
    return { top: a, hoof: b, rest: lie.clone() }
  })
  /** Swings every leg as a walk does: `u` 0..1 through the step, 0.3 radians each way about straight down */
  const pose = (u: number) => {
    const swing = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), -0.3 * Math.sin(u * Math.PI * 2))
    legs.forEach((leg) => leg.top.quaternion.copy(swing).multiply(leg.rest))
  }
  const hoofAt = (i: number) => root.worldToLocal(legs[i].hoof.getWorldPosition(new THREE.Vector3()))
  return { root, legs, pose, hoofAt, stride: new Stride(root) }
}

describe('a horse\u2019s stride', () => {
  it('leaves the clip alone at a walk', () => {
    const h = horse(0.7)
    h.stride.learn(h.pose)
    h.pose(0.25)
    const before = h.hoofAt(0).clone()
    h.stride.reach(1)
    expect(h.hoofAt(0).distanceTo(before)).toBeLessThan(1e-6)
  })

  it('reaches further forward and further back at speed, whichever way the horse faces and the bones lie', () => {
    for (const heading of [0, 2.1]) {
      const h = horse(heading)
      h.stride.learn(h.pose)
      for (const [u, way] of [[0.25, 1], [0.75, -1]]) {
        h.pose(u)
        h.stride.reach(1.3)
        for (let leg = 0; leg < 4; leg++) {
          const at = h.hoofAt(leg)
          const lean = Math.atan2(at.z - h.legs[leg].top.position.z, LEG - at.y)
          expect(lean).toBeCloseTo(way * 0.3 * 1.3, 4)
          expect(Math.abs(at.x)).toBeCloseTo(0.15, 4)
        }
      }
    }
  })

  it('swings about where the leg hangs in the middle of its own stride, not about straight down', () => {
    const h = horse()
    // A leg that works ahead of the vertical: between 0.1 and 0.5 radians forward
    const ahead = (u: number) => h.legs[0].top.quaternion.copy(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), -(0.3 + 0.2 * Math.sin(u * Math.PI * 2)))).multiply(h.legs[0].rest)
    h.stride.learn(ahead)
    ahead(0)
    const before = h.hoofAt(0).clone()
    h.stride.reach(1.5)
    expect(h.hoofAt(0).distanceTo(before)).toBeLessThan(1e-3)
  })

  it('does not wind a leg up when the mixer leaves its bone unwritten from one frame to the next', () => {
    const h = horse()
    h.stride.learn(h.pose)
    h.pose(0.25)
    h.stride.reach(1.3)
    const once = h.hoofAt(2).clone()
    for (let frame = 0; frame < 5; frame++) h.stride.reach(1.3)
    expect(h.hoofAt(2).distanceTo(once)).toBeLessThan(1e-6)
    h.stride.reach(1)
    h.pose(0.25)
    const clip = h.hoofAt(2).clone()
    h.stride.reach(1)
    expect(h.hoofAt(2).distanceTo(clip)).toBeLessThan(1e-6)
  })
})

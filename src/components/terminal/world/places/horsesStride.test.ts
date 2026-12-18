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

/** How far a hoof is ahead of its top joint */
const ahead = (h: ReturnType<typeof horse>, leg: number) => h.hoofAt(leg).z - h.legs[leg].top.position.z

describe('a horse\u2019s stride', () => {
  it('measures the ground one round of the walk covers: the hoof\u2019s way back, over the share of the round it is down for', () => {
    const h = horse()
    h.stride.learn(h.pose)
    expect(h.stride.length).toBeCloseTo((2 * Math.sin(0.3)) / 0.5, 3)
  })

  it('carries a planted hoof back in a straight line at one even speed, whichever way the horse faces and the bones lie', () => {
    for (const heading of [0, 2.1]) {
      const h = horse(heading)
      h.stride.learn(h.pose)
      // Down from a quarter to three quarters of the way through: the sine it swings by would hurry in the middle
      const at = [0.3, 0.4, 0.5, 0.6, 0.7].map((u) => {
        h.pose(u)
        h.stride.reach(1, u)
        return [0, 1, 2, 3].map((leg) => ahead(h, leg))
      })
      for (let i = 1; i < at.length; i++) {
        for (let leg = 0; leg < 4; leg++) expect(at[i - 1][leg] - at[i][leg]).toBeCloseTo(h.stride.length * 0.1, 3)
      }
      expect(Math.abs(h.hoofAt(1).x)).toBeCloseTo(0.15, 4)
    }
  })

  it('reaches further forward and further back at speed, by as much as it is asked', () => {
    const h = horse()
    h.stride.learn(h.pose)
    const span = (gain: number) => {
      const [front, rear] = [0.25, 0.75].map((u) => {
        h.pose(u)
        h.stride.reach(gain, u)
        return ahead(h, 0)
      })
      return front - rear
    }
    expect(span(1)).toBeCloseTo(2 * Math.sin(0.3), 3)
    expect(span(1.3)).toBeCloseTo(2 * Math.sin(0.3) * 1.3, 3)
  })

  it('leaves the swing through the air to the clip, and all of the pose to a clip that is not the walk', () => {
    const h = horse()
    h.stride.learn(h.pose)
    h.pose(0)
    const before = h.hoofAt(0).clone()
    h.stride.reach(1, 0)
    expect(h.hoofAt(0).distanceTo(before)).toBeLessThan(1e-3)
    h.pose(0.4)
    const clip = h.hoofAt(0).clone()
    h.stride.reach(1.3, 0.4, 0)
    expect(h.hoofAt(0).distanceTo(clip)).toBeLessThan(1e-6)
  })

  it('knows the moment of the walk most like the way it stands', () => {
    const h = horse()
    h.stride.learn(h.pose)
    h.pose(0.25)
    expect(h.stride.nearest()).toBeCloseTo(0.25, 1)
  })

  it('does not wind a leg up when the mixer leaves its bone unwritten from one frame to the next', () => {
    const h = horse()
    h.stride.learn(h.pose)
    h.pose(0.3)
    h.stride.reach(1.3, 0.3)
    const once = h.hoofAt(2).clone()
    for (let frame = 0; frame < 5; frame++) h.stride.reach(1.3, 0.3)
    expect(h.hoofAt(2).distanceTo(once)).toBeLessThan(1e-6)
    h.stride.reach(1, 0.3, 0)
    h.pose(0.3)
    const clip = h.hoofAt(2).clone()
    h.stride.reach(1, 0.3, 0)
    expect(h.hoofAt(2).distanceTo(clip)).toBeLessThan(1e-6)
  })
})

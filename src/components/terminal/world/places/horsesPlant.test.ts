import * as THREE from 'three'
import { describe, expect, it } from 'vitest'
import { Planting } from './horsesPlant'
import { Stride } from './horsesStride'

const LEG = 1
const DT = 1 / 60

/** A horse of four straight legs with the model's bone names; `pose(u)` swings them as a walk does, lifting each on its way forward */
function horse() {
  const root = new THREE.Group()
  root.rotation.order = 'YXZ'
  const body = new THREE.Bone()
  body.name = 'spine001_00'
  body.position.y = LEG
  root.add(body)
  const legs = [['shoulderL_016', 'f_hoofL_021', 0.5], ['shoulderR_022', 'f_hoofR_027', 0.5], ['thighL_029', 'r_hoofL_033', -0.5], ['thighR_035', 'r_hoofR_039', -0.5]].map(([top, hoof, z], i) => {
    const [a, b] = [new THREE.Bone(), new THREE.Bone()]
    a.name = top as string
    b.name = hoof as string
    a.position.set(i % 2 ? -0.15 : 0.15, 0, z as number)
    const lie = new THREE.Quaternion().setFromEuler(new THREE.Euler(0.3 * i, 1.2 + i, -0.5))
    a.quaternion.copy(lie)
    b.position.copy(new THREE.Vector3(0, -LEG, 0).applyQuaternion(lie.clone().invert()))
    body.add(a)
    a.add(b)
    return { top: a, hoof: b, rest: lie.clone(), seat: a.position.clone() }
  })
  const pose = (u: number, share = 1) => {
    legs.forEach((leg, i) => {
      const at = (u + i * 0.25) * Math.PI * 2
      leg.top.quaternion.setFromAxisAngle(new THREE.Vector3(1, 0, 0), -0.3 * share * Math.sin(at)).multiply(leg.rest)
      leg.top.position.copy(leg.seat)
      leg.top.position.y += share * 0.05 * Math.max(0, Math.cos(at))
    })
  }
  const stand = () => pose(0, 0)
  const hoofAt = (i: number) => legs[i].hoof.getWorldPosition(new THREE.Vector3())
  stand()
  const stride = new Stride(root)
  stride.learn(pose)
  stand()
  root.updateMatrixWorld(true)
  return { root, legs, pose, stand, hoofAt, stride, plant: new Planting(root, stride, () => 0) }
}

describe('hooves that stay where they were put down', () => {
  it('forgets where the hooves stood when the horse has been moved unposed, and takes no step to fetch them', () => {
    const h = horse()
    h.plant.update(DT, false, 0)
    // Out of sight it walked twenty metres off; nothing posed it on the way
    h.root.position.set(20, 0, -7)
    h.root.rotation.y = 1.3
    h.stand()
    h.root.updateMatrixWorld(true)
    h.plant.forget()
    for (let frame = 0; frame < 60; frame++) {
      h.stand()
      h.plant.update(DT, false, 0)
      expect(h.plant.aloft).toBe(0)
    }
    for (const i of [0, 1, 2, 3]) expect(Math.hypot(h.hoofAt(i).x - 20, h.hoofAt(i).z + 7)).toBeLessThan(0.8)
  })

  it('holds every hoof of a standing horse in its place while the body drifts, turns a little and leans', () => {
    const h = horse()
    h.plant.update(DT, false, 0)
    const before = [0, 1, 2, 3].map(h.hoofAt)
    for (let frame = 1; frame <= 30; frame++) {
      h.root.position.set(0.002 * frame, 0, 0.003 * frame)
      h.root.rotation.set(0.001 * frame, 0.002 * frame, 0.0015 * frame)
      h.stand()
      h.plant.update(DT, false, 0)
    }
    before.forEach((was, i) => expect(h.hoofAt(i).distanceTo(was)).toBeLessThan(2e-3))
    expect(h.plant.aloft).toBe(0)
  })

  it('steps round with its body when it turns on the spot: no hoof dragged, none left far out', () => {
    const h = horse()
    h.plant.update(DT, false, 0)
    let [most, highest, slid, steps, wasUp] = [0, 0, 0, 0, 0]
    const down: (THREE.Vector3 | null)[] = [null, null, null, null]
    // A quarter turn in a second and a half, then two seconds to come to rest
    for (let frame = 0; frame < 210; frame++) {
      h.root.rotation.y = (Math.PI / 2) * Math.min(1, frame / 90)
      h.stand()
      h.plant.update(DT, false, 0)
      most = Math.max(most, h.plant.aloft)
      if (h.plant.aloft > wasUp) steps += 1
      wasUp = h.plant.aloft
      for (let i = 0; i < 4; i++) {
        const at = h.hoofAt(i)
        highest = Math.max(highest, at.y)
        if (at.y > 1e-3) down[i] = null
        else if (!down[i]) down[i] = at.clone()
        else slid = Math.max(slid, Math.hypot(at.x - (down[i] as THREE.Vector3).x, at.z - (down[i] as THREE.Vector3).z))
      }
    }
    // Never more than a hoof and the one across from it in the air
    expect(most).toBeLessThanOrEqual(2)
    expect(steps).toBeGreaterThanOrEqual(4)
    expect(slid).toBeLessThan(2e-3)
    expect(highest).toBeGreaterThan(0.03)
    expect(highest).toBeLessThan(0.1)
    expect(h.plant.aloft).toBe(0)
    // Each hoof ends near its own corner of the turned horse
    for (let i = 0; i < 4; i++) {
      const along = i < 2 ? 0.5 : -0.5
      expect(Math.hypot(h.hoofAt(i).x - along, Math.abs(h.hoofAt(i).z) - 0.15)).toBeLessThan(0.28)
      expect(h.hoofAt(i).y).toBeCloseTo(0, 3)
    }
  })

  it('squares up after a halt with two steps at most, and with none when no hoof is far out', () => {
    const steps = (astray: number[]) => {
      const h = horse()
      h.plant.update(DT, false, 0)
      // The walk left the hooves this far behind where the standing horse would have them
      h.stand()
      h.plant.forget()
      astray.forEach((off, i) => (h.legs[i].top.position.z -= off))
      h.plant.update(DT, false, 0)
      let [count, wasUp] = [0, 0]
      for (let frame = 0; frame < 400; frame++) {
        h.stand()
        h.plant.update(DT, false, 0)
        if (h.plant.aloft > wasUp) count += 1
        wasUp = h.plant.aloft
      }
      return { count, at: [0, 1, 2, 3].map((i) => h.hoofAt(i).z - (i < 2 ? 0.5 : -0.5)) }
    }
    // Hooves a hand or two from square are left where they are
    expect(steps([0.2, -0.15, 0.1, 0.22]).count).toBe(0)
    // All four far out: the two worst are stepped under, the others stand as they stood
    const wide = steps([0.3, 0.42, 0.36, 0.45])
    expect(wide.count).toBe(2)
    expect(Math.abs(wide.at[3])).toBeLessThan(0.01)
    expect(Math.abs(wide.at[1])).toBeLessThan(0.01)
    expect(wide.at[0]).toBeCloseTo(-0.3, 2)
    expect(wide.at[2]).toBeCloseTo(-0.36, 2)
  })

  it('keeps a walking horse\u2019s hooves still on the ground from the moment they land to the moment they lift', () => {
    const h = horse()
    const speed = h.stride.length
    const down: (THREE.Vector3 | null)[] = [null, null, null, null]
    let [slid, floated] = [0, 0]
    for (let frame = 0; frame < 240; frame++) {
      const t = frame * DT
      // Half a second of fading from standing into the walk, the body gathering speed as it does
      const share = Math.min(1, t / 0.5)
      h.root.position.z += speed * share * DT
      const u = (h.root.position.z / h.stride.length) % 1
      h.pose(u, share)
      h.stride.reach(1, u, share)
      h.plant.update(DT, true, u)
      for (let i = 0; i < 4; i++) {
        const at = h.hoofAt(i)
        if (at.y > 1e-3) down[i] = null
        else if (!down[i]) down[i] = at.clone()
        else slid = Math.max(slid, Math.hypot(at.x - down[i].x, at.z - down[i].z))
        floated = Math.max(floated, -at.y)
      }
    }
    expect(slid).toBeLessThan(5e-3)
    expect(floated).toBeLessThan(2e-3)
    expect(h.root.position.z).toBeGreaterThan(2)
  })

  it('brings a hoof caught in the air by a halt straight down, and lowers the body by what the legs are short', () => {
    const h = horse()
    for (let frame = 0; frame < 20; frame++) {
      h.pose(0.4)
      h.stride.reach(1, 0.4)
      h.plant.update(DT, true, 0.4)
    }
    const up = [0, 1, 2, 3].filter((i) => h.hoofAt(i).y > 0.01)
    expect(up.length).toBeGreaterThan(0)
    const was = up.map((i) => h.hoofAt(i))
    for (let frame = 0; frame < 40; frame++) {
      h.pose(0.4)
      h.stride.reach(1, 0.4)
      h.plant.update(DT, false, 0.4)
    }
    up.forEach((i, k) => {
      expect(h.hoofAt(i).y).toBeCloseTo(0, 2)
      expect(Math.hypot(h.hoofAt(i).x - was[k].x, h.hoofAt(i).z - was[k].z)).toBeLessThan(0.02)
    })
    expect(h.plant.sink).toBeLessThan(0)
  })
})

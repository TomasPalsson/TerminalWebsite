import * as THREE from 'three'
import { describe, expect, it } from 'vitest'
import { thinned } from '../creatures/thrift'
import { onIce } from '../ice'
import { PLACES } from '../terrain'
import { BEDS, ROOST, inward, onTheirIce } from './swansLayout'
import { FLEE, Flock, RISE, WATCH, type SwanEvent } from './swansMind'
import { atRest, poseSwan, SINK } from './swansPose'
import { BILL, BONE, BONES, CROWN, HIPS, NECK, alongNeck, holdOf, skinSwan, swanBody, swanFrame } from './swansRig'
import { LENGTH, NOTE } from './swansSound'

const FAR = { x: ROOST.x, z: ROOST.z - 60 }
/** Steps the flock for some seconds with the walker standing at one spot; answers every call made meanwhile */
function pass(flock: Flock, seconds: number, walker: { x: number; z: number }, shown?: number): SwanEvent[] {
  const calls: SwanEvent[] = []
  for (let t = 0; t < seconds; t += 1 / 30) {
    flock.step(1 / 30, walker, shown)
    calls.push(...flock.events.splice(0))
  }
  return calls
}
const north = (metres: number) => ({ x: ROOST.x, z: ROOST.z - metres })

describe('where the swans lie', () => {
  it('is on the ice, with room to the shore, and far enough from the middle for the map to name both', () => {
    for (const bed of BEDS) {
      expect(onIce(bed.x, bed.z)).toBe(true)
      expect(onTheirIce(bed.x, bed.z)).toBe(true)
    }
    expect(Math.hypot(ROOST.x - PLACES.lake.x, ROOST.z - PLACES.lake.z)).toBeGreaterThan(12)
  })

  it('leaves them room to lie without touching', () => {
    BEDS.forEach((a, i) => BEDS.slice(0, i).forEach((b) => expect(Math.hypot(a.x - b.x, a.z - b.z)).toBeGreaterThan(1)))
  })

  it('keeps the pair on a phone and on the weakest device', () => {
    expect([thinned(BEDS.length, 'high'), thinned(BEDS.length, 'low'), thinned(BEDS.length, 'minimal')]).toEqual([3, 2, 2])
  })

  it('knows the way to more ice from anywhere', () => {
    const [ix, iz] = inward(ROOST.x, ROOST.z)
    expect(Math.hypot(ix, iz)).toBeCloseTo(1)
    expect(onTheirIce(ROOST.x + ix * 5, ROOST.z + iz * 5)).toBe(true)
  })
})

describe('the bones the scan is given', () => {
  it('hangs the head and bill on the head, the feet on the legs, the back and tail on the body', () => {
    expect(holdOf(CROWN)).toMatchObject({ first: BONE.head, share: 0 })
    expect(holdOf(BILL)).toMatchObject({ first: BONE.head, share: 0 })
    expect(holdOf([HIPS[0][0], 0.02, HIPS[0][2]])).toMatchObject({ second: BONE.leg, share: 1 })
    expect(holdOf([HIPS[1][0], 0.02, HIPS[1][2]])).toMatchObject({ second: BONE.leg + 1, share: 1 })
    for (const p of [[0, 0.55, -0.1], [0.05, 0.4, -0.6], [0.15, 0.3, 0.1]] as [number, number, number][]) expect(holdOf(p)).toMatchObject({ first: BONE.body, share: 0 })
  })

  it('shares the skin at a joint between the two bones that meet there, and climbs the neck bone by bone', () => {
    const middles = NECK.slice(0, 4).map((a, i) => a.map((v, k) => (v + NECK[i + 1][k]) / 2) as [number, number, number])
    expect(middles.slice(1).map((p) => holdOf(p).first)).toEqual([2, 3, 4])
    const joint = holdOf(NECK[2])
    expect([joint.first, joint.second]).toEqual([2, 3])
    expect(joint.share).toBeCloseTo(0.5, 1)
    // The breast under the neck stays with the body
    expect(holdOf(NECK[0]).share).toBeLessThan(0.15)
  })

  it('measures along the neck from breast to bill', () => {
    expect(alongNeck(NECK[3]).along).toBeCloseTo(3)
    expect(alongNeck(BILL).along).toBeCloseTo(6)
    expect(alongNeck([0.3, 0.74, 0.375]).off).toBeGreaterThan(0.3)
  })

  it('gives every point of a shape two bones whose shares make one', () => {
    const shape = skinSwan(new THREE.BoxGeometry(0.4, 1, 1.2).translate(0, 0.5, 0))
    const [index, weight] = [shape.attributes.skinIndex, shape.attributes.skinWeight]
    for (let i = 0; i < index.count; i++) {
      expect(weight.getX(i) + weight.getY(i)).toBeCloseTo(1)
      expect(Math.max(index.getX(i), index.getY(i))).toBeLessThan(BONES)
    }
  })

  it('makes one swan of a shape: a skin on eight bones, culled by a ball that holds it whatever its neck does', () => {
    const shape = skinSwan(new THREE.BoxGeometry(0.4, 1, 1.2).translate(0, 0.5, 0))
    const { mesh, frame, root } = swanBody(shape, new THREE.MeshStandardMaterial())
    expect(mesh.skeleton.bones.length).toBe(BONES)
    expect(mesh.frustumCulled).toBe(true)
    expect(root.children).toContain(frame.body)
    const ball = mesh.boundingSphere as THREE.Sphere
    for (const p of [BILL, [0, 0, -0.65], [0, 0.95, 0.5]]) expect(ball.containsPoint(new THREE.Vector3(...p))).toBe(true)
  })
})

describe('how a swan holds itself', () => {
  const headOf = (change: Partial<ReturnType<typeof atRest>>) => {
    const frame = swanFrame()
    poseSwan(frame, { ...atRest(), ease: 0, sit: 0, ...change })
    frame.body.updateMatrixWorld(true)
    const at = (p: number[]) => frame.head.localToWorld(new THREE.Vector3(p[0] - NECK[4][0], p[1] - NECK[4][1], p[2] - NECK[4][2]))
    return { frame, crown: at(CROWN), bill: at(BILL) }
  }

  it('stands as the mount stands when nothing is asked of it', () => {
    const { crown, bill } = headOf({})
    expect(crown.distanceTo(new THREE.Vector3(...CROWN))).toBeLessThan(1e-6)
    expect(bill.distanceTo(new THREE.Vector3(...BILL))).toBeLessThan(1e-6)
  })

  it('asleep, lays its head on its back with the bill pointing at its tail, down in the feathers', () => {
    const { crown, bill } = headOf({ tuck: 1 })
    expect(crown.z).toBeLessThan(0.1)
    expect(crown.y).toBeGreaterThan(0.5)
    expect(bill.z).toBeLessThan(crown.z - 0.1)
    expect(bill.y).toBeLessThan(crown.y)
  })

  it('lifts its bill to call, bows it to preen, and turns its head towards what it looks at', () => {
    const rest = headOf({})
    expect(headOf({ call: 1 }).bill.y).toBeGreaterThan(rest.bill.y + 0.08)
    expect(headOf({ preen: 1 }).bill.y).toBeLessThan(rest.bill.y - 0.2)
    expect(headOf({ look: 1.5 }).bill.x).toBeGreaterThan(rest.bill.x + 0.15)
    expect(headOf({ look: -1.5 }).bill.x).toBeLessThan(rest.bill.x - 0.15)
  })

  it('lying down, sinks onto its belly and draws its legs up out of sight; walking, swings them against each other', () => {
    const lying = headOf({ sit: 1 }).frame
    expect(lying.body.position.y).toBeCloseTo(-SINK)
    expect(lying.legs[0].scale.x).toBeLessThan(0.1)
    const walking = headOf({ stride: 1, step: Math.PI / 2 }).frame
    expect(walking.legs[0].rotation.x).toBeCloseTo(-walking.legs[1].rotation.x)
    expect(Math.abs(walking.legs[0].rotation.x)).toBeGreaterThan(0.3)
    expect(walking.legs[0].scale.x).toBe(1)
  })
})

describe('what the swans do', () => {
  it('sleep with their bills under their wings while nobody is about, and make no sound', () => {
    const flock = new Flock()
    expect(pass(flock, 20, FAR)).toEqual([])
    for (const swan of flock.swans) {
      expect(swan.mode).toBe('sleep')
      expect(swan.pose.tuck).toBe(1)
      expect(swan.pose.sit).toBe(1)
    }
  })

  it('wake one after the other as somebody comes: the lightest sleeper first; and all look that way', () => {
    const flock = new Flock()
    pass(flock, 4, north(22))
    expect(flock.swans.map((s) => s.mode)).toEqual(['rest', 'sleep', 'sleep'])
    expect(flock.swans[0].pose.tuck).toBe(0)
    pass(flock, 4, north(10))
    expect(flock.swans.map((s) => s.mode)).toEqual(['rest', 'rest', 'rest'])
    for (const swan of flock.swans) {
      expect(swan.pose.sit).toBe(1)
      expect(Math.abs(swan.pose.look)).toBeGreaterThan(0.5)
    }
  })

  it('get to their feet and call when somebody is close, and stay where they are', () => {
    const flock = new Flock()
    pass(flock, 5, north(10))
    const calls = pass(flock, 6, north(RISE - 1.5))
    expect(calls.filter((c) => c.swan === 0).length).toBeGreaterThanOrEqual(3)
    expect(new Set(calls.map((c) => c.swan)).size).toBeGreaterThan(1)
    for (const swan of flock.swans) {
      expect(swan.mode).toBe('up')
      expect(swan.pose.sit).toBe(0)
      expect(Math.hypot(swan.x - swan.bed.x, swan.z - swan.bed.z)).toBeLessThan(0.01)
    }
  })

  it('walk off from somebody too close: away from them, never off the ice, never into each other, until there is room', () => {
    const flock = new Flock()
    const walker = north(FLEE - 2)
    pass(flock, 3, north(RISE - 1))
    for (let t = 0; t < 30; t += 1 / 30) {
      flock.step(1 / 30, walker)
      for (const swan of flock.swans) expect(onTheirIce(swan.x, swan.z)).toBe(true)
    }
    flock.swans.forEach((a, i) => {
      expect(Math.hypot(a.x - walker.x, a.z - walker.z)).toBeGreaterThan(FLEE)
      expect(a.pose.stride).toBe(0)
      flock.swans.slice(0, i).forEach((b) => expect(Math.hypot(a.x - b.x, a.z - b.z)).toBeGreaterThan(0.6))
    })
  })

  it('come back when they are left alone, lie down as they lay and go to sleep again', () => {
    const flock = new Flock()
    pass(flock, 3, north(RISE - 1))
    pass(flock, 12, north(1))
    expect(Math.hypot(flock.swans[0].x - BEDS[0].x, flock.swans[0].z - BEDS[0].z)).toBeGreaterThan(1.5)
    pass(flock, 60, FAR)
    for (const swan of flock.swans) {
      expect(swan.mode).toBe('sleep')
      expect(Math.hypot(swan.x - swan.bed.x, swan.z - swan.bed.z)).toBeLessThan(0.15)
      expect(Math.abs(Math.atan2(Math.sin(swan.yaw - swan.bed.yaw), Math.cos(swan.yaw - swan.bed.yaw)))).toBeLessThan(0.1)
      expect(swan.pose.tuck).toBe(1)
    }
  })

  it('are off at once when a snowball lands among them, calling, however far away the thrower stands', () => {
    const flock = new Flock()
    const thrower = north(18)
    pass(flock, 2, thrower)
    flock.startle()
    const calls = pass(flock, 5, thrower)
    expect(new Set(calls.map((c) => c.swan)).size).toBe(3)
    for (const swan of flock.swans) expect(Math.hypot(swan.x - swan.bed.x, swan.z - swan.bed.z)).toBeGreaterThan(0.8)
  })

  it('pass the time lying awake: one looks round or preens when somebody stands a long way off', () => {
    const flock = new Flock()
    let [preened, looked] = [0, 0]
    for (let t = 0; t < 120; t += 1 / 30) {
      // Near enough to keep the lightest sleeper awake, too far for it to watch them
      flock.step(1 / 30, north(22))
      preened = Math.max(preened, flock.swans[0].pose.preen)
      looked = Math.max(looked, Math.abs(flock.swans[0].pose.look))
    }
    expect(WATCH).toBeLessThan(22)
    expect(flock.swans[0].mode).toBe('rest')
    expect(preened).toBe(1)
    expect(looked).toBeGreaterThan(0.2)
  })

  it('leaves the young one out where only the pair is shown: it neither moves nor calls nor is in the way', () => {
    const flock = new Flock()
    const calls = pass(flock, 12, north(2), 2)
    expect(calls.every((c) => c.swan < 2)).toBe(true)
    expect(flock.swans[2].mode).toBe('sleep')
    expect([flock.swans[2].x, flock.swans[2].z]).toEqual([BEDS[2].x, BEDS[2].z])
  })
})

describe('the call', () => {
  it('is a short note that breaks upwards and falls off a little', () => {
    expect(NOTE[1]).toBeGreaterThan(NOTE[0] * 1.3)
    expect(NOTE[2]).toBeLessThan(NOTE[1])
    expect(LENGTH).toBeLessThan(0.5)
  })
})

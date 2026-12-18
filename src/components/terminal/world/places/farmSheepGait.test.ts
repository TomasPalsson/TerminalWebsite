import * as THREE from 'three'
import { describe, expect, it } from 'vitest'
import { BREEDS, DUTY, LANDS, STRIDE, astride, bend, cycleOf, newTread, poseOf, restPose, step, tread, type Step } from './farmSheepGait'
import { Flock, GAIT_RATE, SPEED, type Sheep } from './farmWander'

const standing = (over: Partial<Sheep> = {}): Sheep => ({ ...new Flock({ x0: -5, x1: 5, z0: -5, z1: 5 }, 1, 1).sheep[0], gait: 0, walk: 0, look: 0, pitch: 0, chew: 0, shake: 0, ...over })
const at = (cycle: number, lands: number): Step => step(cycle, lands, { along: 0, lift: 0 })

describe('the flock of eight', () => {
  it('has a lamb, two with horns, and no two of one colour and size', () => {
    expect(BREEDS).toHaveLength(8)
    expect(BREEDS.filter((b) => b.horns)).toHaveLength(2)
    const lamb = BREEDS[2]
    expect(BREEDS.every((b) => b === lamb || b.scale > lamb.scale * 1.4)).toBe(true)
    expect(lamb.head).toBeGreaterThan(1.1)
    expect(new Set(BREEDS.map((b) => b.wool.join() + b.scale)).size).toBe(8)
  })
})

describe('a step', () => {
  it('keeps a planted foot on the ground and carries it back at an even pace', () => {
    const [a, b, c] = [at(0.1, 0), at(0.2, 0), at(0.3, 0)]
    expect([a.lift, b.lift, c.lift]).toEqual([0, 0, 0])
    expect(a.along - b.along).toBeCloseTo(b.along - c.along, 9)
    expect(a.along).toBeGreaterThan(b.along)
  })

  it('lifts the foot and brings it forward again without a jump at either end', () => {
    expect(at(DUTY + 0.5 * (1 - DUTY), 0).lift).toBeCloseTo(1, 6)
    expect(at(DUTY - 1e-6, 0).along).toBeCloseTo(at(DUTY + 1e-6, 0).along, 4)
    expect(at(1 - 1e-6, 0).along).toBeCloseTo(at(0, 0).along, 4)
    expect(at(1 - 1e-6, 0).lift).toBeCloseTo(0, 4)
  })

  it('is a walk in four beats: never fewer than two feet down, and each foot lands a quarter after the last', () => {
    for (let cycle = 0; cycle < 1; cycle += 0.01) {
      expect(LANDS.filter((lands) => at(cycle, lands).lift === 0).length).toBeGreaterThanOrEqual(2)
    }
    LANDS.forEach((lands) => expect(at(lands, lands).along).toBeCloseTo(0.5, 9))
    expect(LANDS).toEqual([0, 0.25, 0.5, 0.75])
  })

  it('covers the ground as fast as the flock moves the sheep, whatever its size', () => {
    for (const size of [1, 0.55]) {
      const dt = 0.01
      const before = at(cycleOf(1, size), 0).along
      const after = at(cycleOf(1 + GAIT_RATE * dt, size), 0).along
      // Metres the planted foot went back under the model, sized up to the world
      expect((before - after) * STRIDE * size).toBeCloseTo(SPEED * dt, 6)
    }
  })
})

describe('bending a leg', () => {
  const [root, pole, knee] = [new THREE.Vector3(0, 2, 0), new THREE.Vector3(0, 0, 1), new THREE.Vector3()]

  it('puts the joint both bone lengths from the ends, on the side asked for', () => {
    const target = new THREE.Vector3(0, 0.6, 0.3)
    bend(root, target, 1, 0.8, pole, knee)
    expect(knee.distanceTo(root)).toBeCloseTo(1, 6)
    expect(knee.distanceTo(target)).toBeCloseTo(0.8, 6)
    expect(knee.z).toBeGreaterThan(0.15)
    expect(knee.x).toBeCloseTo(0, 9)
  })

  it('reaches straight for what is too far', () => {
    bend(root, new THREE.Vector3(0, -5, 0), 1, 0.8, pole, knee)
    expect(knee.y).toBeCloseTo(1, 2)
    expect(Number.isFinite(knee.z)).toBe(true)
  })
})

describe('a pose', () => {
  it('stands still on all four feet', () => {
    const pose = poseOf(standing(), 3, 0.4, 1, 0, 0, restPose())
    pose.feet.forEach((f) => expect(Math.abs(f.y) + Math.abs(f.z)).toBeCloseTo(0, 9))
    expect(pose.jaw).toBe(0)
    expect(pose.roll).toBeCloseTo(0, 9)
  })

  it('steps when walking, and picks its feet up on the spot when it turns', () => {
    const walking = poseOf(standing({ walk: 1, gait: 2 }), 3, 0.4, 1, 0, 0, restPose())
    expect(Math.max(...walking.feet.map((f) => Math.abs(f.z)))).toBeGreaterThan(STRIDE * 0.2)
    let lifted = 0
    for (let steps = 0; steps < 6; steps += 0.2) {
      const turning = poseOf(standing(), 3, 0.4, 1, 1, steps, restPose())
      turning.feet.forEach((f) => expect(f.z).toBeCloseTo(0, 9))
      lifted = Math.max(lifted, ...turning.feet.map((f) => f.y))
    }
    expect(lifted).toBeGreaterThan(0.03)
  })

  it('hangs and turns its head as the flock says, works its jaw when chewing and shakes after a pat', () => {
    const eating = poseOf(standing({ pitch: 0.85, look: 0.5, chew: 1 }), 3, 0.4, 1, 0, 0, restPose())
    expect(eating.pitch).toBeGreaterThan(0.8)
    expect(eating.yaw).toBe(0.5)
    const jaws = [0, 0.1, 0.2, 0.3, 0.4, 0.5].map((t) => poseOf(standing({ chew: 1 }), t, 0.4, 1, 0, 0, restPose()).jaw)
    expect(Math.max(...jaws) - Math.min(...jaws)).toBeGreaterThan(0.5)
    const rolls = [0, 0.03, 0.06, 0.09, 0.12, 0.15, 0.18, 0.21].map((t) => poseOf(standing({ shake: 1 }), t, 0.4, 1, 0, 0, restPose()).roll)
    expect(Math.max(...rolls)).toBeGreaterThan(0.1)
    expect(Math.min(...rolls)).toBeLessThan(-0.1)
  })
})

describe('feet that hold their ground', () => {
  const RESTS = [[0.1, -0.25], [0.1, 0.25], [-0.1, -0.25], [-0.1, 0.25]] as const

  it('leaves a planted foot behind by as far as the body goes on, and steps it half a stride ahead again', () => {
    const [feet, pose] = [newTread(), restPose()]
    let worst = 0
    let furthest = 0
    for (let i = 1; i <= 400; i++) {
      const before = [...feet.z]
      const cycle = cycleOf(i * GAIT_RATE * 0.01, 1)
      tread(feet, cycle, 1, SPEED * 0.01, 0, RESTS, pose)
      LANDS.forEach((lands, k) => {
        // After the first round every planted foot goes back under the body exactly as fast as the body goes forward
        if (i > 150 && at(cycle, lands).lift === 0 && at(cycle - 0.02, lands).lift === 0) worst = Math.max(worst, Math.abs(before[k] - feet.z[k] - SPEED * 0.01))
        furthest = Math.max(furthest, Math.abs(feet.z[k]))
      })
    }
    expect(worst).toBeLessThan(1e-9)
    expect(furthest).toBeGreaterThan(STRIDE * 0.45)
    expect(furthest).toBeLessThanOrEqual(STRIDE * 0.75 + 1e-9)
    expect(pose.feet[0].z).toBe(feet.z[0])
  })

  it('stands still on the snow while the body turns over it', () => {
    const [feet, pose] = [newTread(), restPose()]
    // All four are down at the start of a round of a sheep that is not stepping: turn a little to the left
    tread(feet, 0.3, 0, 0, 0.1, RESTS, pose)
    const k = LANDS.findIndex((lands) => at(0.3, lands).lift === 0)
    const [x, z] = [RESTS[k][0] + feet.x[k], RESTS[k][1] + feet.z[k]]
    // Turned back by as much, it is where it rested
    expect(x * Math.cos(-0.1) - z * Math.sin(-0.1)).toBeCloseTo(RESTS[k][0], 6)
    expect(x * Math.sin(-0.1) + z * Math.cos(-0.1)).toBeCloseTo(RESTS[k][1], 6)
    expect(astride(feet)).toBe(true)
  })

  it('steps back under the body once it has stopped', () => {
    const [feet, pose] = [newTread(), restPose()]
    for (let i = 1; i <= 200; i++) tread(feet, cycleOf(i * GAIT_RATE * 0.01, 1), 1, SPEED * 0.01, 0, RESTS, pose)
    expect(astride(feet)).toBe(true)
    for (let i = 201; i <= 400 && astride(feet); i++) tread(feet, cycleOf(i * GAIT_RATE * 0.01, 1), 0, 0, 0, RESTS, pose)
    expect(astride(feet)).toBe(false)
  })
})

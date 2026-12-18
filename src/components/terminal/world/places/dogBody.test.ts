import * as THREE from 'three'
import { describe, expect, it } from 'vitest'
import { DogBody } from './dogBody'
import type { DogMind } from './dogMind'

const CLIPS = ['0|standing_0', '0|sitting_0', '0|shake_0', '0|rollover_0', '0|play_dead_0']

function dog() {
  const scene = new THREE.Group()
  const bone = Object.assign(new THREE.Bone(), { name: 'spine_1_jnt' })
  scene.add(bone)
  // Every clip turns the one bone, so the mixer has something to run
  const animations = CLIPS.map((name) => new THREE.AnimationClip(name, 8, [new THREE.QuaternionKeyframeTrack('spine_1_jnt.quaternion', [0, 8], [0, 0, 0, 1, 0, 0, 0, 1])]))
  const body = new DogBody({ scene, animations })
  const mind = { x: 0, z: 0, heading: 0, speed: 0, sitting: true, trick: null, wag: 0, look: { yaw: 0, pitch: 0 } } as unknown as DogMind
  const rollover = body.actor.mixer.clipAction(animations[3])
  return { body, mind, rollover }
}

describe('the dog doing a trick while nobody looks', () => {
  it('runs the clip with the clock while it is posed every frame', () => {
    const { body, mind, rollover } = dog()
    let t = 10
    body.pose(mind, 1 / 60, t, () => 0)
    mind.trick = 'rollover'
    for (let i = 0; i < 120; i++) body.pose(mind, 1 / 60, (t += 1 / 60), () => 0)
    expect(rollover.time).toBeCloseTo(2, 1)
  })

  it('is where the trick has got to when it is looked at again, not where it was left', () => {
    const { body, mind, rollover } = dog()
    let t = 10
    mind.trick = 'rollover'
    for (let i = 0; i < 60; i++) body.pose(mind, 1 / 60, (t += 1 / 60), () => 0)
    // Four seconds with its back turned on: only moved; then posed with the one second it is owed at most
    for (let i = 0; i < 240; i++) body.move(mind, () => 0)
    t += 4
    body.pose(mind, 1, t, () => 0)
    expect(rollover.time).toBeCloseTo(5, 1)
    // And on from there at its own pace
    for (let i = 0; i < 60; i++) body.pose(mind, 1 / 60, (t += 1 / 60), () => 0)
    expect(rollover.time).toBeCloseTo(6, 1)
    // Looked at again after the trick is over, it is sitting, not half way through a roll
    mind.trick = null
    body.pose(mind, 1, t + 5, () => 0)
    expect(body.actor.playing).toBe('0|sitting_0')
    expect(body.actor.weightOf('0|rollover_0')).toBe(0)
  })
})

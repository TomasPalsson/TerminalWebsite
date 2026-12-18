import * as THREE from 'three'
import { describe, expect, it } from 'vitest'
import { Actor, slices } from './actor'

/** A one-bone animal whose bone climbs a metre a second for four seconds */
function model() {
  const bone = new THREE.Bone()
  bone.name = 'spine'
  const scene = new THREE.Group()
  const mesh = new THREE.SkinnedMesh(new THREE.BoxGeometry(), new THREE.MeshStandardMaterial())
  mesh.add(bone)
  mesh.bind(new THREE.Skeleton([bone]))
  scene.add(mesh)
  const times = Array.from({ length: 121 }, (_, i) => i / 30)
  const take = new THREE.AnimationClip('take', 4, [new THREE.VectorKeyframeTrack('spine.position', times, times.flatMap((t) => [0, t, 0]))])
  return { scene, animations: [take] }
}

const spine = (a: Actor) => a.root.getObjectByName('spine')!

describe('actor', () => {
  it('cuts a long take into named pieces that start at their own beginning', () => {
    const [walk, stand] = slices(model().animations[0], { walk: [0, 1], stand: [2, 3] })
    expect([walk.name, stand.name]).toEqual(['walk', 'stand'])
    expect(Math.abs(walk.duration - 1)).toBeLessThan(0.05)
    expect(stand.tracks[0].values[1]).toBeCloseTo(2, 2)
  })

  it('keeps a bone that has no key inside a piece where the take has it', () => {
    const still = new THREE.QuaternionKeyframeTrack('spine.quaternion', [0, 4], [0, 0, 0, 1, 0, 1, 0, 0])
    const [piece] = slices(new THREE.AnimationClip('take', 4, [still]), { middle: [1, 3] })
    expect(piece.duration).toBeCloseTo(2, 5)
    expect(Array.from(piece.tracks[0].times)).toEqual([0, 2])
    const a = new Actor(model(), [piece]).play('middle', { fade: 0 })
    a.update(0)
    expect(spine(a).quaternion.angleTo(new THREE.Quaternion(0, 0, 0, 1))).toBeCloseTo(Math.PI / 4, 2)
    a.update(1.999)
    expect(spine(a).quaternion.angleTo(new THREE.Quaternion(0, 0, 0, 1))).toBeCloseTo((Math.PI * 3) / 4, 2)
  })

  it('gives every actor its own bones', () => {
    const m = model()
    const [a, b] = [new Actor(m), new Actor(m)]
    a.play('take', { fade: 0 }).update(1)
    b.play('take', { fade: 0 }).update(3)
    expect(spine(a).position.y).toBeCloseTo(1, 2)
    expect(spine(b).position.y).toBeCloseTo(3, 2)
    expect(spine(a)).not.toBe(spine(b))
  })

  it('plays, paces and reports what it is doing', () => {
    const a = new Actor(model())
    expect(a.playing).toBeNull()
    a.play('take', { fade: 0 }).pace(2).update(1)
    expect(a.playing).toBe('take')
    expect(a.progress).toBeCloseTo(0.5, 2)
    expect(a.phaseOf('take')).toBeCloseTo(0.5, 2)
    expect(a.weightOf('take')).toBe(1)
    expect([a.phaseOf('gallop'), a.weightOf('gallop')]).toEqual([0, 0])
    expect(a.has('gallop')).toBe(false)
    a.play('gallop')
    expect(a.playing).toBe('take')
  })

  it('holds the last frame of a clip played once', () => {
    const a = new Actor(model())
    a.play('take', { fade: 0, once: true }).update(9)
    expect(spine(a).position.y).toBeCloseTo(4, 2)
  })
})

import * as THREE from 'three'
import { describe, expect, it, vi } from 'vitest'
import { Gull } from './birdsGull'
import type { Lane } from './birdsFlight'

vi.mock('./birdsSound', () => ({ gullCry: () => undefined }))

const LANE: Lane = { x: 0, z: -40, rx: 20, rz: 16, y: 13, swell: 2, period: 29, eight: false, phase: 4 }
const POST = { x: 2, y: 3, z: -10, face: 0.4 }

function gull() {
  const scene = new THREE.Group()
  const clips = ['row', 'glide'].map((name) => new THREE.AnimationClip(name, 1, []))
  const shown: [number, number, number][] = []
  const still = new THREE.Group()
  const visits = { stands: [POST], still, head: { uYaw: { value: 0 }, uNod: { value: 0 } }, blend: (a: number, b: number, fold: number) => void shown.push([a, b, fold]) }
  return { bird: new Gull({ scene, animations: clips }, clips, LANE, 3, () => 0.5, visits), shown, still }
}

describe('the gull that comes down to the pier', () => {
  it('lands on its post, becomes the standing bird over several frames, and becomes the flying one again as it leaves', () => {
    const { bird, shown, still } = gull()
    const far = new THREE.Vector3(0, 2, 40)
    let t = 0
    // It comes down some half a minute in, and has landed when the standing bird has been put on the post
    for (; t < 80 && still.position.distanceTo(new THREE.Vector3(POST.x, POST.y, POST.z)) > 1e-6; t += 1 / 60) bird.frame(1 / 60, t, far)
    expect(t).toBeLessThan(80)
    const landing = shown.length
    for (let i = 0; i < 60; i++) bird.frame(1 / 60, (t += 1 / 60), far)
    const down = shown.slice(landing)
    expect(down.length).toBeGreaterThan(15)
    expect(down.at(-1)).toEqual([1, 0, 1])
    down.forEach(([standing, flying], i) => {
      expect(standing + flying).toBeGreaterThanOrEqual(0.99)
      if (i) expect(Math.abs(standing - down[i - 1][0])).toBeLessThan(0.2)
    })
    // Somebody walks up to the post: it is off, and no bird is there one frame and gone the next
    const near = new THREE.Vector3(POST.x + 1, 2, POST.z)
    const leaving = shown.length
    for (let i = 0; i < 60; i++) bird.frame(1 / 60, (t += 1 / 60), near)
    const up = shown.slice(leaving)
    expect(up.length).toBeGreaterThan(15)
    expect(up.at(-1)).toEqual([0, 1, 0])
    up.forEach(([standing], i) => i && expect(Math.abs(standing - up[i - 1][0])).toBeLessThan(0.2))
  })
})

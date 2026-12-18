import * as THREE from 'three'
import { describe, expect, it } from 'vitest'
import { BREEDS } from './farmSheepGait'
import { coat, darkLift, hornsGeometry, markBare } from './farmSheepLook'

describe('horns', () => {
  const horns = hornsGeometry()
  const position = horns.attributes.position

  it('are a pair, one the mirror of the other, growing from the crown down past the ears', () => {
    horns.computeBoundingBox()
    const box = horns.boundingBox as THREE.Box3
    expect(box.min.x).toBeCloseTo(-box.max.x, 5)
    expect(box.max.y).toBeGreaterThan(5.7)
    expect(box.min.y).toBeLessThan(5)
  })

  it('face outwards: every triangle looks away from the middle of its own ring', () => {
    const index = horns.index as THREE.BufferAttribute
    const [a, b, c, mid, n] = [0, 1, 2, 3, 4].map(() => new THREE.Vector3())
    const sides = 7
    let wrong = 0
    for (let i = 0; i < index.count; i += 3) {
      a.fromBufferAttribute(position, index.getX(i))
      b.fromBufferAttribute(position, index.getX(i + 1))
      c.fromBufferAttribute(position, index.getX(i + 2))
      const ring = Math.floor(index.getX(i) / sides) * sides
      mid.set(0, 0, 0)
      for (let k = 0; k < sides; k++) mid.add(n.fromBufferAttribute(position, ring + k))
      mid.multiplyScalar(1 / sides)
      n.subVectors(b, a).cross(c.clone().sub(a))
      if (n.dot(a.add(b).add(c).multiplyScalar(1 / 3).sub(mid)) < 0) wrong++
    }
    expect(wrong).toBe(0)
  })
})

describe('a coat', () => {
  it('marks what hangs on the head and lower legs as bare, the rest as fleece', () => {
    const bones = ['Torso_1', 'Head_2', 'FrontLowerLegL_3'].map((name) => Object.assign(new THREE.Bone(), { name }))
    const geometry = new THREE.BufferGeometry()
    geometry.setAttribute('position', new THREE.Float32BufferAttribute([0, 0, 0, 0, 1, 0, 0, 2, 0], 3))
    geometry.setAttribute('skinIndex', new THREE.Uint16BufferAttribute([0, 1, 0, 0, 1, 0, 0, 0, 2, 0, 0, 0], 4))
    geometry.setAttribute('skinWeight', new THREE.Float32BufferAttribute([1, 0, 0, 0, 0.5, 0.5, 0, 0, 2, 0, 0, 0], 4))
    const mesh = new THREE.SkinnedMesh(geometry, new THREE.MeshStandardMaterial())
    mesh.bind(new THREE.Skeleton(bones))
    markBare(mesh)
    expect(Array.from(geometry.attributes.aBare.array)).toEqual([0, 0.5, 1])
  })

  it('is one shader for the whole flock, a material each', () => {
    const [white, black] = [coat({ map: null, normalMap: null }, BREEDS[0]), coat({ map: null, normalMap: null }, BREEDS[7])]
    expect(white).not.toBe(black)
    expect(white.customProgramCacheKey()).toBe(black.customProgramCacheKey())
  })

  it('lifts a dark fleece out of the night and leaves a white one alone', () => {
    expect(darkLift(BREEDS[0].wool)).toBe(0)
    expect(darkLift(BREEDS[2].wool)).toBe(0)
    expect(darkLift(BREEDS[7].wool)).toBeGreaterThan(0.95)
    expect(darkLift(BREEDS[3].wool)).toBeGreaterThan(0.2)
    expect(darkLift(BREEDS[3].wool)).toBeLessThan(darkLift(BREEDS[7].wool))
  })
})

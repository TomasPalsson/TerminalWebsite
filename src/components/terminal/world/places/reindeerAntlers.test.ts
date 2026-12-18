import * as THREE from 'three'
import { describe, expect, it } from 'vitest'
import { TALL, antlerVertices, antlered, antlers } from './reindeerAntlers'

/** A body from the ground to y = 1, an eye near the top of it, and an antler on each side from y = 1.5 to y = 2 */
function creature(): THREE.BufferGeometry {
  const triangles = [
    [[-1, 0, 0], [1, 0, 0], [0, 1, 0]],
    [[0, 1, 0], [1, 0, 0], [0, 1, 1]],
    [[0.1, 1.2, 0], [0.2, 1.2, 0], [0.1, 1.3, 0]],
    [[0.5, 1.5, 0], [0.7, 1.5, 0], [0.9, 2, 0]],
    [[-0.5, 1.5, 0], [-0.7, 1.5, 0], [-0.9, 2, 0]],
  ]
  const geometry = new THREE.BufferGeometry()
  geometry.setAttribute('position', new THREE.BufferAttribute(new Float32Array(triangles.flat(2)), 3))
  // The body's two triangles share an edge, as the model's do
  geometry.setIndex([0, 1, 2, 2, 1, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14])
  return geometry
}

describe('finding the antlers', () => {
  it('takes the pieces that start above the brow and reach the top, by side', () => {
    const [left, right] = antlerVertices(creature())
    expect(left).toEqual([9, 10, 11])
    expect(right).toEqual([12, 13, 14])
  })

  it('leaves a mesh without any alone', () => {
    const plain = new THREE.BufferGeometry()
    plain.setAttribute('position', new THREE.BufferAttribute(new Float32Array([0, 0, 0, 1, 0, 0, 0, 1, 0]), 3))
    plain.setIndex([0, 1, 2])
    expect(antlerVertices(plain)).toEqual([[], []])
  })
})

describe('antlers of another size', () => {
  it('draws each in towards its root and touches nothing else', () => {
    const from = creature()
    const made = antlered(from, 0.5)
    const [a, b] = [from.attributes.position, made.attributes.position]
    for (let i = 0; i < 9; i++) expect([b.getX(i), b.getY(i), b.getZ(i)]).toEqual([a.getX(i), a.getY(i), a.getZ(i)])
    // The tip comes half way down to the lowest point of its antler
    expect(b.getY(11)).toBeCloseTo(1.75, 5)
    expect(b.getY(14)).toBeCloseTo(1.75, 5)
    expect(b.getX(11)).toBeGreaterThan(0)
    expect(b.getX(14)).toBeLessThan(0)
    expect(a.getY(11)).toBe(2)
  })

  it('leaves none at size 0', () => {
    const made = antlered(creature(), 0)
    const p = made.attributes.position
    expect(new Set([9, 10, 11].map((i) => `${p.getX(i)},${p.getY(i)}`)).size).toBe(1)
  })
})

describe('antlers grown for an animal', () => {
  const box = (size: number) => {
    const geometry = antlers(size, 0.07) as THREE.BufferGeometry
    geometry.computeBoundingBox()
    return geometry.boundingBox as THREE.Box3
  }
  const triangles = (size: number) => ((antlers(size, 0.07) as THREE.BufferGeometry).index as THREE.BufferAttribute).count / 3

  it('gives a bull a pair that stands tall, spreads wide and reaches over his face', () => {
    const { min, max } = box(1)
    expect(max.y).toBeGreaterThan(TALL)
    expect(max.x - min.x).toBeGreaterThan(0.6)
    expect(max.x).toBeCloseTo(-min.x, 5)
    expect(max.z).toBeGreaterThan(0.25)
    expect(min.z).toBeLessThan(-0.2)
  })

  it('gives a cow fewer points and a calf only spikes, and nothing at size 0', () => {
    expect(triangles(1)).toBeGreaterThan(triangles(0.5))
    expect(triangles(0.5)).toBeGreaterThan(triangles(0.2))
    expect(triangles(1)).toBeLessThan(700)
    expect(box(0.2).max.y).toBeLessThan(0.2)
    expect(antlers(0, 0.07)).toBeNull()
  })

  it('faces every side outward: the left antler is the right one in a mirror', () => {
    const geometry = antlers(1, 0.07) as THREE.BufferGeometry
    const [p, n, index] = [geometry.attributes.position, geometry.attributes.normal, geometry.index as THREE.BufferAttribute]
    const [a, b, c, face, mean] = [0, 1, 2, 3, 4].map(() => new THREE.Vector3())
    for (let i = 0; i < index.count; i += 3) {
      const [ia, ib, ic] = [index.getX(i), index.getX(i + 1), index.getX(i + 2)]
      a.fromBufferAttribute(p, ia)
      face.crossVectors(b.fromBufferAttribute(p, ib).sub(a), c.fromBufferAttribute(p, ic).sub(a))
      mean.fromBufferAttribute(n, ia).add(b.fromBufferAttribute(n, ib)).add(c.fromBufferAttribute(n, ic))
      expect(face.dot(mean)).toBeGreaterThan(0)
    }
  })
})

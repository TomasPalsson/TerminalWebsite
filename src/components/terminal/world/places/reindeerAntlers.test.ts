import * as THREE from 'three'
import { describe, expect, it } from 'vitest'
import { TALL, antlerVertices, antlered, antlers, crowned } from './reindeerAntlers'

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

describe('skin and antlers as one shape', () => {
  /** A skin packed as a baked one is: whole numbers that stand for fractions, three corners tied to bones 0 to 2 */
  const skin = () => {
    const geometry = new THREE.BufferGeometry()
    geometry.setAttribute('position', new THREE.BufferAttribute(new Int16Array([0, 0, 0, 32767, 0, 0, 0, 32767, 0]), 3, true))
    geometry.setAttribute('normal', new THREE.BufferAttribute(new Int8Array([0, 0, 127, 0, 0, 127, 0, 0, 127]), 3, true))
    geometry.setAttribute('uv', new THREE.BufferAttribute(new Uint16Array([0, 0, 65535, 0, 0, 65535]), 2, true))
    geometry.setAttribute('skinIndex', new THREE.BufferAttribute(new Uint8Array([0, 0, 0, 0, 1, 0, 0, 0, 2, 0, 0, 0]), 4))
    geometry.setAttribute('skinWeight', new THREE.BufferAttribute(new Uint8Array([255, 0, 0, 0, 255, 0, 0, 0, 255, 0, 0, 0]), 4, true))
    geometry.setIndex([0, 1, 2])
    return geometry
  }

  it('keeps the skin as it was and hangs the antlers on one bone', () => {
    const pair = antlers(1, 0.07) as THREE.BufferGeometry
    const horn = pair.attributes.position.count
    const made = crowned(skin(), pair, 7)
    expect(made.attributes.position.count).toBe(3 + horn)
    expect(made.attributes.position.getX(1)).toBeCloseTo(1, 4)
    expect(made.attributes.uv.getY(2)).toBeCloseTo(1, 4)
    expect(made.attributes.skinIndex.getX(2)).toBe(2)
    expect(made.attributes.skinWeight.getX(2)).toBeCloseTo(1, 4)
    for (const i of [3, 3 + horn - 1]) {
      expect(made.attributes.aBone.getX(i)).toBe(1)
      expect([made.attributes.skinIndex.getX(i), made.attributes.skinIndex.getY(i)]).toEqual([7, 0])
      expect([made.attributes.skinWeight.getX(i), made.attributes.skinWeight.getY(i)]).toEqual([1, 0])
      expect(made.attributes.position.getY(i)).toBeCloseTo(pair.attributes.position.getY(i - 3), 5)
    }
    expect(made.attributes.aBone.getX(0)).toBe(0)
    const index = Array.from(made.index?.array ?? [])
    expect(index.slice(0, 3)).toEqual([0, 1, 2])
    expect(index.length).toBe(3 + (pair.index?.count ?? 0))
    expect(Math.min(...index.slice(3))).toBe(3)
    expect(Math.max(...index)).toBe(3 + horn - 1)
  })

  it('makes a skin without antlers all hide', () => {
    const made = crowned(skin(), null, -1)
    expect(Array.from(made.attributes.aBone.array)).toEqual([0, 0, 0])
    expect(made.index?.count).toBe(3)
  })
})

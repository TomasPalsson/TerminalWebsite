import { describe, expect, it } from 'vitest'
import * as THREE from 'three'
import { groundAt } from '../terrain'
import { layoutWood, type Rock, type Stump } from './woodLayout'
import { rockGeometry, stumpMatrix, unitShapes } from './woodStones'

/** A stand-in for the baked set: two blocks of different sizes, standing on y = 0 */
function fakeSet(): THREE.Group {
  const set = new THREE.Group()
  for (const [w, h, d] of [[4, 1, 2], [1, 3, 6]]) set.add(new THREE.Mesh(new THREE.BoxGeometry(w, h, d).translate(0, h / 2, 0), new THREE.MeshStandardMaterial()))
  return set
}

describe('scanned rocks', () => {
  const shapes = unitShapes(fakeSet())

  it('are brought to one size: half the longest side is 1', () => {
    shapes.forEach((g) => {
      g.computeBoundingBox()
      const size = g.boundingBox?.getSize(new THREE.Vector3()) ?? new THREE.Vector3()
      expect(Math.max(size.x, size.z)).toBeCloseTo(2)
      expect(g.boundingBox?.min.y).toBeCloseTo(0)
    })
    expect(shapes[0].boundingBox?.max.y).toBeCloseTo(0.5)
  })

  it('are read from a model only once', () => {
    const set = fakeSet()
    expect(unitShapes(set)).toBe(unitShapes(set))
  })

  it('lie part under the ground, and every vertex knows how far above it is', () => {
    const rock: Rock = { x: 20, z: 60, r: 1.2, part: 0, yaw: 0.7, tilt: 0.1, sink: 0.4, lone: true }
    const g = rockGeometry(shapes, [rock])
    const { position, aFoot } = g.attributes
    const feet = Array.from(aFoot.array)
    expect(Math.min(...feet)).toBeLessThan(-0.1)
    expect(Math.max(...feet)).toBeGreaterThan(0.1)
    for (let i = 0; i < position.count; i++) {
      expect(Math.abs(aFoot.getX(i) - (position.getY(i) - groundAt(position.getX(i), position.getZ(i))))).toBeLessThan(0.08)
      expect(Math.hypot(position.getX(i) - rock.x, position.getZ(i) - rock.z)).toBeLessThan(rock.r * 1.6)
    }
  })

  it('make one geometry of the whole layout, with whole triangles and unit normals', () => {
    const { rocks } = layoutWood()
    const g = rockGeometry(shapes, rocks)
    expect(g.attributes.position.count).toBe(rocks.length * 24)
    expect(g.index?.count).toBe(rocks.length * 36)
    expect(Math.max(...Array.from(g.index?.array ?? []))).toBe(g.attributes.position.count - 1)
    const n = new THREE.Vector3()
    for (let i = 0; i < g.attributes.normal.count; i += 7) expect(n.fromBufferAttribute(g.attributes.normal, i).length()).toBeCloseTo(1)
    expect(Array.from(g.attributes.position.array).every(Number.isFinite)).toBe(true)
  })
})

describe('the scanned stump', () => {
  it('is scaled to the stump wanted and sunk until its skirt of forest floor is under the snow', () => {
    const stump: Stump = { x: 54, z: 40, radius: 0.33, tall: 1.5, yaw: 1, lone: false }
    const [p, q, s] = [new THREE.Vector3(), new THREE.Quaternion(), new THREE.Vector3()]
    stumpMatrix(stump, new THREE.Matrix4()).decompose(p, q, s)
    expect(s.x).toBeCloseTo(1)
    expect(s.y).toBeCloseTo(1.5)
    expect(p.y).toBeCloseTo(groundAt(54, 40) - 0.22 * 1.5)
    stumpMatrix({ ...stump, radius: 0.66 }, new THREE.Matrix4()).decompose(p, q, s)
    expect(s.x).toBeCloseTo(2)
  })
})

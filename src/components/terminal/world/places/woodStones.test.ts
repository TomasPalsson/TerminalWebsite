import { describe, expect, it } from 'vitest'
import * as THREE from 'three'
import { groundAt, slopeAt } from '../terrain'
import { layoutWood, type Rock, type Stump } from './woodLayout'
import { rockGeometry, stumpMatrix, stumpShape, unitShapes } from './woodStones'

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
  const stump: Stump = { x: 54, z: 40, radius: 0.33, tall: 1.5, yaw: 1, lone: false }

  it('is scaled to the stump wanted and sunk until its skirt of forest floor is under the snow', () => {
    const m = stumpMatrix(stump, new THREE.Matrix4())
    expect(Math.hypot(m.elements[0], m.elements[2])).toBeCloseTo(1)
    expect(m.elements[5]).toBeCloseTo(1.5)
    expect(m.elements[13]).toBeCloseTo(groundAt(54, 40) - 0.22 * 1.5)
    const wide = stumpMatrix({ ...stump, radius: 0.66 }, new THREE.Matrix4())
    expect(Math.hypot(wide.elements[0], wide.elements[2])).toBeCloseTo(2)
  })

  it('leans with the land so its foot lies on the snow all round, and its sides stay upright', () => {
    const m = stumpMatrix(stump, new THREE.Matrix4())
    const [slopeX, slopeZ] = slopeAt(54, 40)
    const rim = new THREE.Vector3(1, 0.22, 0).applyMatrix4(m)
    expect(rim.y - groundAt(54, 40)).toBeCloseTo(slopeX * (rim.x - 54) + slopeZ * (rim.z - 40))
    const [low, high] = [new THREE.Vector3(0.2, 0.3, 0.1).applyMatrix4(m), new THREE.Vector3(0.2, 0.5, 0.1).applyMatrix4(m)]
    expect([high.x - low.x, high.z - low.z]).toEqual([0, 0])
  })

  /** A stand-in for the scan: a ring of mound at its rim, one at the foot of the wood, the wood and its ragged top */
  const scan = () => {
    const g = new THREE.BufferGeometry()
    g.setAttribute('position', new THREE.Float32BufferAttribute([0.8, 0, 0, 0, 0.02, -0.8, 0.5, 0.2, 0, 0.35, 0.3, 0, 0.25, 0.47, 0, 0, 0.56, 0.1], 3))
    g.setIndex([0, 1, 2, 2, 1, 3, 3, 1, 4, 4, 1, 5])
    return stumpShape(g)
  }

  it('saws the top off level and stands the wood up', () => {
    const at = scan().attributes.position
    expect(at.getY(5) - at.getY(4)).toBeLessThan(0.02)
    expect(at.getY(4) - 0.22).toBeGreaterThan(0.3)
  })

  it('presses the mound into a low drift that ends under the ground, further out than it was', () => {
    const g = scan()
    const at = g.attributes.position
    expect(at.getY(0)).toBeLessThan(0.22 - 0.05)
    expect(at.getX(0)).toBeGreaterThan(0.8)
    expect(at.getY(2)).toBeGreaterThan(0.2)
    expect(at.getY(2)).toBeLessThan(0.22 + 0.04)
    expect(Array.from(g.attributes.aFoot.array).map((f) => f < 0)).toEqual([true, true, true, false, false, false])
    expect(g.attributes.normal.getY(0)).toBeGreaterThan(0.9)
  })
})

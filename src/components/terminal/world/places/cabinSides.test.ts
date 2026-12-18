import { describe, expect, it } from 'vitest'
import * as THREE from 'three'
import { mergeParts } from '../../room/geometry'
import { DOOR, X_OUT, Z_NORTH, Z_SOUTH } from './cabinDims'
import { SIDES, SPARE, bySide, inView, lookFrom, sideAt } from './cabinSides'

const boxAt = (x: number, z: number) => ({ shape: new THREE.BoxGeometry(0.5, 0.5, 0.5).translate(x, 0.5, z).toNonIndexed() })
const cornersOf = (g: THREE.BufferGeometry) => Array.from((g.index as THREE.BufferAttribute).array)

/** A walker's eye at (x, z) looking at (tx, tz) */
function eye(x: number, z: number, tx: number, tz: number) {
  const camera = new THREE.PerspectiveCamera(42, 16 / 9, 0.05, 1600)
  camera.position.set(x, 0.7, z)
  camera.lookAt(tx, 0.7, tz)
  camera.updateProjectionMatrix()
  lookFrom(camera)
}

describe('the sides the cabin is drawn in', () => {
  // A long plank that runs from behind the south wall to well in front of it, and a box on either side
  const plank = { shape: new THREE.BoxGeometry(0.4, 0.1, 6, 1, 1, 12).translate(1, 3, Z_SOUTH).toNonIndexed() }
  const parts = [boxAt(DOOR.x, Z_SOUTH + 0.4), boxAt(-3, Z_NORTH), plank]
  const merged = mergeParts(parts)
  const views = bySide(merged)

  it('puts what is in front of the south wall in the front, and everything else with the rest', () => {
    expect(sideAt(Z_SOUTH + 0.5)).toBe('front')
    expect(sideAt(Z_SOUTH - 1)).toBe('rest')
    expect(sideAt(Z_NORTH - 1)).toBe('rest')
  })

  it('draws every triangle once, in one side or the other, from the same corners', () => {
    const drawn = SIDES.flatMap((side) => cornersOf(views[side]!.shape)).sort((a, b) => a - b)
    expect(drawn).toEqual([...Array(merged.attributes.position.count).keys()])
    SIDES.forEach((side) => expect(views[side]!.shape.attributes.position).toBe(merged.attributes.position))
    SIDES.forEach((side) => expect(cornersOf(views[side]!.shape).length % 3).toBe(0))
  })

  it('cuts what lies across the wall where the wall is, and boxes each side by what is in it', () => {
    expect(views.rest!.box.max.z).toBeLessThan(Z_SOUTH + 0.4)
    expect(views.rest!.box.min.z).toBeCloseTo(Z_NORTH - 0.25, 5)
    expect(views.front!.box.max.z).toBeCloseTo(Z_SOUTH + 3, 5)
    expect(views.front!.box.min.z).toBeGreaterThan(Z_SOUTH - 0.8)
    expect(views.front!.box.min.x).toBeCloseTo(DOOR.x - 0.25, 5)
    expect(views.rest!.shape.boundingSphere!.containsPoint(new THREE.Vector3(-3, 0.5, Z_NORTH))).toBe(true)
  })

  it('takes a geometry with an index as it does one without, and leaves out a side with nothing in it', () => {
    const north = bySide(new THREE.BoxGeometry(1, 1, 1).translate(0, 0, Z_NORTH))
    expect(Object.keys(north)).toEqual(['rest'])
    expect(cornersOf(north.rest!.shape)).toHaveLength(36)
  })
})

describe('what of the cabin is in the picture', () => {
  const house = new THREE.Box3(new THREE.Vector3(-X_OUT, -1, Z_NORTH), new THREE.Vector3(X_OUT, 4.2, Z_SOUTH + 0.3))

  it('is not the house, for whoever has it at their back, however near', () => {
    eye(DOOR.x, Z_SOUTH + 0.3 + SPARE + 0.1, 14, 30)
    expect(inView(house)).toBe(false)
    eye(DOOR.x, Z_SOUTH + 0.3 + SPARE + 0.1, -20, 30)
    expect(inView(house)).toBe(false)
  })

  it('is the house, for whoever looks at any of it', () => {
    eye(DOOR.x, Z_SOUTH + 1.05, DOOR.x, 0)
    expect(inView(house)).toBe(true)
    eye(DOOR.x, Z_SOUTH + 1.05, 30, Z_SOUTH - 3)
    expect(inView(house)).toBe(true)
    eye(-9, -6, 0, 2)
    expect(inView(house)).toBe(true)
    eye(0, 2, 5, 5)
    expect(inView(house)).toBe(true)
    eye(40, 40, 0, 2)
    expect(inView(house)).toBe(true)
  })

  it('is whatever is near the edge of the picture, so that a turn of the head finds it there', () => {
    const post = new THREE.Box3(new THREE.Vector3(3, 0, 10), new THREE.Vector3(3.2, 1, 10.2))
    // Looking east: the post is 10 m south, well out; turned until it is just out of the picture, it still counts
    eye(3, 0, 30, 0)
    expect(inView(post)).toBe(false)
    eye(3, 0, 3 + 7.27, 10)
    expect(inView(post)).toBe(true)
  })
})

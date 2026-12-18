import * as THREE from 'three'
import { Z_SOUTH } from './cabinDims'

/**
 * The cabin is drawn in two goes, so that what is not in the picture is not drawn: whoever comes out of the door
 * stands under the porch with the whole house at their back, and a house is too big, and they too near it, for the
 * ball it would be culled by to help. Each go is a view of the same corners (as shade.ts's `bySize` makes), kept or
 * left out by the box it fills: what stands in front of the south wall, and the rest.
 */
export const SIDES = ['front', 'rest'] as const
export type Side = (typeof SIDES)[number]

/** How far inside the south wall the front begins */
const FRONT = Z_SOUTH - 0.2

/** Which go a triangle whose middle is at z is drawn in */
export const sideAt = (z: number): Side => (z < FRONT ? 'rest' : 'front')

const AT = new THREE.Vector3()

/** One go: its corners as a shape, and the box they fill */
export type View = { shape: THREE.BufferGeometry; box: THREE.Box3 }

/** A geometry as a view for each side of the house: every triangle goes with the side its middle is on */
export function bySide(merged: THREE.BufferGeometry): Partial<Record<Side, View>> {
  const position = merged.attributes.position as THREE.BufferAttribute
  const count = merged.index ? merged.index.count : position.count
  const cornerAt = (k: number) => (merged.index ? merged.index.getX(k) : k)
  const corners: Record<Side, number[]> = { front: [], rest: [] }
  const boxes: Record<Side, THREE.Box3> = { front: new THREE.Box3(), rest: new THREE.Box3() }
  for (let k = 0; k + 2 < count; k += 3) {
    const [a, b, c] = [cornerAt(k), cornerAt(k + 1), cornerAt(k + 2)]
    const side = sideAt((position.getZ(a) + position.getZ(b) + position.getZ(c)) / 3)
    corners[side].push(a, b, c)
    for (const corner of [a, b, c]) boxes[side].expandByPoint(AT.fromBufferAttribute(position, corner))
  }
  const views: Partial<Record<Side, View>> = {}
  for (const side of SIDES) {
    if (!corners[side].length) continue
    const shape = new THREE.BufferGeometry()
    Object.entries(merged.attributes).forEach(([name, attribute]) => shape.setAttribute(name, attribute))
    shape.setIndex(new THREE.BufferAttribute(new Uint32Array(corners[side]), 1))
    shape.boundingBox = boxes[side].clone()
    shape.boundingSphere = boxes[side].getBoundingSphere(new THREE.Sphere())
    views[side] = { shape, box: boxes[side] }
  }
  return views
}

/** A box is taken for seen this far beyond its sides, so that a turn of the head finds everything already there */
export const SPARE = 0.5
const [FRUSTUM, SEEN, WIDER] = [new THREE.Frustum(), new THREE.Matrix4(), new THREE.Box3()]
/** The eight corners of what the camera sees, in the world */
const CORNERS = Array.from({ length: 8 }, () => new THREE.Vector3())
const AXES = ['x', 'y', 'z'] as const

/** Readies `inView` for a camera as it stands now */
export function lookFrom(camera: THREE.Camera) {
  camera.updateMatrixWorld()
  FRUSTUM.setFromProjectionMatrix(SEEN.copy(camera.matrixWorld).invert().premultiply(camera.projectionMatrix))
  CORNERS.forEach((corner, k) => corner.set(k & 1 ? 1 : -1, k & 2 ? 1 : -1, k & 4 ? 1 : -1).unproject(camera))
}

/** Whether all that the camera sees lies to one side of a box: which its six planes alone do not tell of a box right beside it */
function apart(box: THREE.Box3): boolean {
  for (const axis of AXES) {
    let [below, above] = [true, true]
    for (const corner of CORNERS) {
      if (corner[axis] >= box.min[axis]) below = false
      if (corner[axis] <= box.max[axis]) above = false
    }
    if (below || above) return true
  }
  return false
}

/** Whether any of a box, and a little more, may be in the picture of the camera last given to `lookFrom` */
export function inView(box: THREE.Box3): boolean {
  WIDER.copy(box).expandByScalar(SPARE)
  return FRUSTUM.intersectsBox(WIDER) && !apart(WIDER)
}

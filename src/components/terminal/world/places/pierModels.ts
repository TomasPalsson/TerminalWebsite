import * as THREE from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { mergeParts, type Part } from '../../room/geometry'
import { meshesOf, plainGeometry } from '../creatures/models'
import { BELL, GALLOWS_X, MOORINGS, PX, TOP } from './pierLayout'
import type { Vec3 } from './pierShapes'

/** Where the scanned things stand: which shape of pier.glb, its foot, its turn about y, its size against the scan's */
export type Standing = { shape: 'barrel' | 'chest' | 'buoy'; at: Vec3; turn: number; scale: number }

export const CARGO: Vec3 = [PX - 0.85, TOP, -45.4]
export const BARREL: Vec3 = [PX + 0.9, TOP, -47.2]

export const STANDING: Standing[] = [
  { shape: 'barrel', at: BARREL, turn: 0.7, scale: 0.8 },
  // The sea chest lies along the walkway, its latch towards whoever passes; the fish crates are stacked behind it
  { shape: 'chest', at: [CARGO[0] + 0.18, TOP - 0.005, CARGO[2] + 0.02], turn: Math.PI / 2 + 0.06, scale: 1 },
  // The lifebuoy hangs flat against the gallows post, facing the walkway
  { shape: 'buoy', at: [GALLOWS_X + 0.145, TOP + 0.84, BELL.z], turn: Math.PI / 2, scale: 0.92 },
]

/** The corner of the shared picture that a square of pier.glb is unwrapped over: [u0, v0, u1, v1] */
export function cornerOf(square: THREE.BufferGeometry): [number, number, number, number] {
  const { uv } = square.attributes
  const [us, vs] = [0, 1].map((k) => Array.from({ length: uv.count }, (_, i) => uv.getComponent(i, k)))
  return [Math.min(...us), Math.min(...vs), Math.max(...us), Math.max(...vs)]
}

/** Moves a shape's own unwrapping, 0 to 1 both ways, into a corner of the shared picture */
export function intoCorner(shape: THREE.BufferGeometry, [u0, v0, u1, v1]: [number, number, number, number]): THREE.BufferGeometry {
  const { uv } = shape.attributes
  for (let i = 0; i < uv.count; i++) uv.setXY(i, u0 + (u1 - u0) * uv.getX(i), v0 + (v1 - v0) * uv.getY(i))
  return shape
}

/** One of the fat iron posts the boat is tied to, standing on y = 0: a drum and a wider head, unwrapped for the rust */
function bollard(): THREE.BufferGeometry[] {
  return [new THREE.CylinderGeometry(0.125, 0.14, 0.55, 16, 3).translate(0, 0.27, 0), new THREE.CylinderGeometry(0.12, 0.19, 0.08, 16).translate(0, 0.56, 0), new THREE.CylinderGeometry(0.15, 0.17, 0.035, 16).translate(0, 0.02, 0)]
}

const SPOT = { m: new THREE.Matrix4(), q: new THREE.Quaternion(), e: new THREE.Euler(), p: new THREE.Vector3(), s: new THREE.Vector3() }

const placed = (shape: THREE.BufferGeometry, at: Vec3, turn: number, scale: number) => {
  const { m, q, e, p, s } = SPOT
  return shape.clone().applyMatrix4(m.compose(p.set(...at), q.setFromEuler(e.set(0, turn, 0)), s.setScalar(scale)))
}

/** Position, normal and unwrapping only: what every piece must be to be joined */
function bare(shape: THREE.BufferGeometry): THREE.BufferGeometry {
  Object.keys(shape.attributes).forEach((name) => !['position', 'normal', 'uv'].includes(name) && shape.deleteAttribute(name))
  shape.clearGroups()
  return shape
}

/** Everything photographed that stands on the boards, and the bollards in rusted iron, as one geometry */
export function propsGeometry(model: THREE.Object3D): THREE.BufferGeometry {
  const shapeOf = (name: string) => bare(plainGeometry(meshesOf(model).find((mesh) => mesh.name === name) as THREE.Mesh))
  const iron = cornerOf(shapeOf('iron'))
  const scans = STANDING.map(({ shape, at, turn, scale }) => placed(shapeOf(shape), at, turn, scale))
  const posts = MOORINGS.flatMap(({ x, z }, i) => bollard().map((part) => placed(intoCorner(bare(part), iron), [x, TOP, z], i * 2.1, 1)))
  return mergeGeometries([...scans, ...posts])
}

/** The planks' picture, as pier.glb carries it on a square of its own */
export function planksPicture(model: THREE.Object3D): THREE.Texture {
  const square = meshesOf(model).find((mesh) => mesh.name === 'planks') as THREE.Mesh
  return (square.material as THREE.MeshStandardMaterial).map as THREE.Texture
}

/** Marks parts made in code so that a scanned thing's material leaves their colours alone: see pierLook */
export function unscanned(parts: Part[]): THREE.BufferGeometry {
  const g = mergeParts(parts)
  g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(g.attributes.position.count * 2).fill(-1), 2))
  return g
}

/**
 * The scanned rowing boat in the boat's own axes (waterline y = 0, bow towards -z), with what is made in code and
 * rides in it joined on. `keel` is how deep it draws.
 */
export function boatGeometry(model: THREE.Object3D, keel: number, fittings: Part[]): THREE.BufferGeometry {
  const hull = bare(plainGeometry(meshesOf(model)[0])).toNonIndexed()
  hull.rotateY(Math.PI).translate(0, -keel, 0)
  hull.setAttribute('color', new THREE.BufferAttribute(new Float32Array(hull.attributes.position.count * 3).fill(1), 3))
  return mergeGeometries([hull, unscanned(fittings)])
}

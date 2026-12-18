import * as THREE from 'three'
import { groundAt, slopeAt } from '../terrain'
import { WINDOW, Z_NORTH } from './cabinDims'

/**
 * When no lad is down in the valley, the prints of small boots still lead away from under the cabin window (where
 * the shoe stands in December) towards the mountains in the south-west: somebody was here, and went home.
 */
type Pt = { x: number; z: number }

/** The way he went: from under the window, round the west end of the house, and off between the church and the star hill */
const WAY: [number, number][] = [[WINDOW.x - 1.5, Z_NORTH - 0.75], [-4.6, Z_NORTH - 1.4], [-7.5, 1.5], [-10, 8], [-13, 15], [-17.5, 23], [-20.5, 32], [-25, 41], [-31, 49]]
/** Metres between one print and the next (short legs), and how far each lies to its side of the line */
export const [PACE, ASIDE] = [0.34, 0.075]

export type Print = Pt & { y: number; yaw: number; left: boolean }

/** The first `count` prints of the trail, each on the snow where it fell */
export function trail(count: number): Print[] {
  const line = new THREE.CatmullRomCurve3(WAY.map(([x, z]) => new THREE.Vector3(x, 0, z)))
  const long = line.getLength()
  const [at, along] = [new THREE.Vector3(), new THREE.Vector3()]
  return Array.from({ length: Math.min(count, Math.floor(long / PACE)) }, (_, i) => {
    const k = (i * PACE) / long
    line.getPointAt(k, at)
    line.getTangentAt(k, along)
    const left = i % 2 === 0
    const side = left ? ASIDE : -ASIDE
    const [x, z] = [at.x + along.z * side, at.z - along.x * side]
    return { x, z, y: groundAt(x, z), yaw: Math.atan2(along.x, along.z), left }
  })
}

const UP = new THREE.Vector3(0, 1, 0)

/** A small boot's sole, toe to +z, lying flat: the ball of the foot and the heel */
export function soleShape(): THREE.BufferGeometry {
  const sole = new THREE.Shape()
  sole.absellipse(0, 0.035, 0.04, 0.062, 0, Math.PI * 2)
  const heel = new THREE.Shape()
  heel.absellipse(0, -0.052, 0.03, 0.034, 0, Math.PI * 2)
  return new THREE.ShapeGeometry([sole, heel], 5).rotateX(-Math.PI / 2).scale(1, 1, -1)
}

/** Lays the prints into an instanced mesh, each tilted to the snow it is in */
export function lay(mesh: THREE.InstancedMesh, prints: Print[]) {
  const pose = new THREE.Object3D()
  const [normal, tilt] = [new THREE.Vector3(), new THREE.Quaternion()]
  prints.forEach((print, i) => {
    const [dx, dz] = slopeAt(print.x, print.z, 0.2)
    tilt.setFromUnitVectors(UP, normal.set(-dx, 1, -dz).normalize())
    pose.position.set(print.x, print.y + 0.012, print.z)
    pose.quaternion.setFromAxisAngle(UP, print.yaw + (print.left ? 0.14 : -0.14)).premultiply(tilt)
    pose.updateMatrix()
    mesh.setMatrixAt(i, pose.matrix)
  })
  mesh.count = prints.length
  mesh.instanceMatrix.needsUpdate = true
  mesh.computeBoundingSphere()
}

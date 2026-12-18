import * as THREE from 'three'
import { tube, type Part } from '../../room/geometry'
import { slab, type Vec3 } from './pierShapes'

/** The rowing boat in its own axes: waterline y = 0, bow toward -z, 3.7 m long. Empty, it draws this little, and its bottom boards stay dry. */
export const LENGTH = 3.7
export const KEEL = 0.1

/** The bow lantern stands on the bow thwart: the middle of its flame */
export const BOW_LANTERN: Vec3 = [0.02, 0.57, -1.05]

/** A cage lantern with a carrying handle, on a block that keeps it from sliding */
function bowLantern(): Part[] {
  const [x, y, z] = BOW_LANTERN
  const iron = '#18191b'
  const wires = [[-1, -1], [-1, 1], [1, -1], [1, 1]].map(([a, b]): Part => ({ shape: new THREE.CylinderGeometry(0.005, 0.005, 0.15, 5), color: iron, at: [x + a * 0.045, y + 0.05, z + b * 0.045] }))
  return [
    { shape: slab(0.2, 0.05, 0.16, 0.01), color: '#5f4e3a', at: [x, y - 0.065, z] },
    { shape: slab(0.14, 0.02, 0.14, 0.004), color: iron, at: [x, y - 0.03, z] },
    ...wires,
    { shape: new THREE.CylinderGeometry(0.02, 0.09, 0.05, 4), color: iron, at: [x, y + 0.14, z], turn: [0, Math.PI / 4, 0] },
    { shape: tube([[x - 0.07, y + 0.15, z], [x, y + 0.26, z], [x + 0.07, y + 0.15, z]], 0.005, 4), color: iron },
  ]
}

/** A coil of mooring line thrown down on the stern bench */
function sternCoil(): Part[] {
  const points: Vec3[] = Array.from({ length: 25 }, (_, i) => [Math.cos(i * 0.62) * (0.16 - i * 0.003), 0.495 + i * 0.0025, 1.45 + Math.sin(i * 0.62) * (0.13 - i * 0.0025)])
  return [{ shape: tube(points, 0.014, 5, 60), color: '#a8946a' }]
}

/** What is made in code and rides in the scanned boat */
export const fittingParts = (): Part[] => [...bowLantern(), ...sternCoil()]

/** Where the lines tie on: the stem head and the corner of the transom, in boat axes */
export const BOW_CLEAT: Vec3 = [0, 0.66, -1.8]
export const STERN_CLEAT: Vec3 = [-0.25, 0.56, 1.8]

import * as THREE from 'three'
import { box, mergeParts, type Part } from '../../room/geometry'
import { prism } from './cabinGeo'
import { GROUND, OVERHANG, STOVE, X_OUT, Z_MID, Z_NORTH, Z_SOUTH, roofY } from './cabinDims'
import { BENCH } from './cabinProps'

/** Snow and sheet on the roof, so its shadow is as thick as the roof itself */
const ROOF_THICKNESS = 0.16

/** One slope of the roof as a solid, from the ground up: planar top, so two of them make the ridge */
function slope(zEdge: number, zRidge: number): THREE.BufferGeometry {
  const x = X_OUT + OVERHANG
  return prism([[-x, zEdge], [x, zEdge], [x, zRidge], [-x, zRidge]], GROUND, (_x, z) => roofY(z) + ROOF_THICKNESS)
}

/**
 * The cabin as a few dozen triangles: it stands in for the timber in the moon's shadow pass, so the
 * boards' own thousands are not drawn twice. Never drawn on screen.
 */
export function shadowCaster(): THREE.BufferGeometry {
  const parts: Part[] = [
    { shape: slope(Z_NORTH - OVERHANG, Z_MID) },
    { shape: slope(Z_SOUTH + OVERHANG, Z_MID) },
    { shape: box(0.6, 2.3, 0.6, 0.01), at: [STOVE.x, 3.4, STOVE.z] },
    { shape: box(0.3, 0.9, 0.3, 0.01), at: [STOVE.x, 5.0, STOVE.z] },
    { shape: box(2.5, 0.08, 1.05, 0.01), at: [-1.35, 1.85, Z_SOUTH + 0.5], turn: [0.24, 0, 0] },
    { shape: box(1.2, 1.5, 0.6, 0.02), at: [2.84, GROUND + 0.75, Z_SOUTH + 0.28] },
    { shape: box(BENCH.w, 0.55, BENCH.d, 0.02), at: [BENCH.x, -0.72, BENCH.z] },
  ]
  return mergeParts(parts)
}

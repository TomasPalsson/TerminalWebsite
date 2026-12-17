import * as THREE from 'three'
import { box, lathe, rod, tube, type Part } from '../../room/geometry'
import { boulder, put } from './lighthouseGeometry'
import { NORTH, PLINTH, shaftRadius } from './lighthouseLayout'

const IRON = '#25282d'
const STONE = '#858995'
const DOOR_Z = shaftRadius(PLINTH + 1) * Math.cos(Math.PI / 8)

/** Three snowed steps up to the door, as drawn; `STEPS` is what feet find */
export const STEP_TOPS = [0.28, 0.56]
export const STEPS = [
  { x: 0, z: DOOR_Z + 0.5, w: 1.9, d: 0.9, top: STEP_TOPS[1] },
  { x: 0, z: DOOR_Z + 1.2, w: 2.2, d: 0.7, top: STEP_TOPS[0] },
]

/** Door, doorway, steps and the light switch's box on the wall beside it */
export function doorParts(): Part[] {
  const z = DOOR_Z
  const parts: Part[] = [
    put(box(1.55, 2.5, 0.5, 0.06), STONE, [0, PLINTH + 1.25, z + 0.02]),
    put(box(1.0, 2.0, 0.14, 0.001), '#5a3a26', [0, PLINTH + 1.0, z + 0.2]),
    put(box(1.3, 0.2, 0.3, 0.001), '#8e929c', [0, PLINTH + 2.06, z + 0.22]),
    ...[-0.33, -0.11, 0.11, 0.33].map((x) => put(box(0.012, 2.0, 0.02, 0.001), '#2a190f', [x, PLINTH + 1.0, z + 0.28])),
    put(box(0.1, 0.1, 0.1, 0.001), '#a89160', [0.33, PLINTH + 1.0, z + 0.32]),
    ...[0.45, 1.5].map((y) => put(box(0.96, 0.08, 0.04, 0.001), IRON, [0, PLINTH + y, z + 0.29])),
    ...STEPS.map((s, i) => put(box(s.w, s.top + 0.02 - (i ? 0 : 0), s.d, 0.05), STONE, [s.x, s.top / 2, s.z])),
    put(box(0.3, 0.42, 0.14, 0.001), '#3a3d44', [-1.3, PLINTH + 1.3, z + 0.1]),
    put(box(0.05, 0.22, 0.04, 0.001), '#a89160', [-1.3, PLINTH + 1.32, z + 0.22], [0, 0, -0.5]),
  ]
  for (let i = 0; i < 6; i++) parts.push(put(new THREE.CylinderGeometry(0.03, 0, 0.14 + (i % 3) * 0.08, 6), '#cfe9f6', [-0.55 + i * 0.22, PLINTH + 2.55 - (i % 2) * 0.04, z + 0.2]))
  return parts
}

/** Where the switch is, and the door, in the tower's frame */
export const SWITCH_AT: [number, number, number] = [-1.3, PLINTH + 1.3, DOOR_Z + 0.25]
export const DOOR_AT: [number, number, number] = [0, PLINTH + 1.0, DOOR_Z + 0.3]

export const HORN = { x: -3.7, z: 3.2 }

/** The foghorn: a riveted compressor drum on a stone footing, and a trumpet as wide as a person turned out to sea */
export function hornParts(): Part[] {
  const { x, z } = HORN
  const bell = lathe([[0.1, 0], [0.11, 0.5], [0.15, 1.0], [0.25, 1.45], [0.46, 1.85], [0.78, 2.18], [0.84, 2.2], [0.8, 2.22], [0.5, 1.9], [0.28, 1.5], [0.17, 1.02], [0.12, 0.5], [0.09, 0.0]], 28)
  const drum = lathe([[0, 0], [0.6, 0], [0.64, 0.05], [0.62, 0.1], [0.62, 1.0], [0.67, 1.04], [0.67, 1.12], [0.58, 1.2], [0.3, 1.27], [0, 1.3]], 28)
  const [dx, dz] = [Math.sin(NORTH), Math.cos(NORTH)]
  const [hx, hz] = [x - dx * 0.3, z - dz * 0.3]
  const flare: [number, number, number] = [Math.PI / 2 - 0.35, NORTH, 0]
  const hoop = (r: number, up: number, tube = 0.03) => put(new THREE.TorusGeometry(r, tube, 5, 20).rotateX(Math.PI / 2), IRON, [x + dx * 0.2 + dx * up * 0.94, 1.45 + up * 0.34, z + dz * 0.2 + dz * up * 0.94], flare)
  const parts: Part[] = [
    put(box(1.7, 0.5, 1.7, 0.12), STONE, [x, 0.2, z]),
    put(drum, '#4c5750', [hx, 0.45, hz]),
    ...[0.45, 0.85].map((up) => put(new THREE.TorusGeometry(0.64, 0.025, 5, 24).rotateX(Math.PI / 2), IRON, [hx, 0.45 + up, hz])),
    // The valve wheel on the lid and the bell's hoops and flared lip
    put(rod(0.025, 0.28, 6), IRON, [hx + dx * 0.1, 1.9, hz + dz * 0.1]),
    put(new THREE.TorusGeometry(0.13, 0.018, 4, 12).rotateX(Math.PI / 2), IRON, [hx + dx * 0.1, 2.06, hz + dz * 0.1]),
    put(bell, '#7a3b1c', [x + dx * 0.2, 1.45, z + dz * 0.2], flare),
    hoop(0.19, 1.2),
    hoop(0.3, 1.58),
    hoop(0.82, 2.2, 0.04),
    put(tube([[hx, 1.5, hz], [hx - dx * 0.1, 2.5, hz - dz * 0.1 + 0.4]], 0.05, 6), IRON, [0, 0, 0]),
    put(rod(0.05, 1.3, 6), IRON, [x + dx * 0.9, 0.65, z + dz * 0.9 + 0.3]),
  ]
  // Bolts round the drum's footing
  for (let k = 0; k < 10; k++) parts.push(put(new THREE.SphereGeometry(0.035, 4, 3), '#2a2c30', [hx + Math.sin(k * 0.628) * 0.645, 0.78, hz + Math.cos(k * 0.628) * 0.645]))
  return parts
}

export const POLE = { x: -2.2, z: 6.1, height: 6.4 }
export const FLAG_AT: [number, number, number] = [POLE.x, POLE.height - 0.62, POLE.z]

/** A leaning flagpole with a snowed foot */
export function poleParts(): Part[] {
  const { x, z, height } = POLE
  return [
    put(rod(0.045, height, 8, 0.03), '#c9c6bc', [x, height / 2, z], [0.015, 0, 0.012]),
    put(new THREE.SphereGeometry(0.07, 10, 8), '#d6b24a', [x + 0.075, height + 0.04, z]),
    put(boulder(0.5, 3, [1.2, 0.55, 1.1]), '#3a3b40', [x, 0.05, z]),
    put(boulder(0.36, 8, [1.1, 0.5, 1.0]), '#33353a', [x + 0.5, 0.0, z + 0.2]),
  ]
}

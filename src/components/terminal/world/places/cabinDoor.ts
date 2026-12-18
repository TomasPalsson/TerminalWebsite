import * as THREE from 'three'
import { box, rod, type Part } from '../../room/geometry'
import { seededRandom } from '../../random'
import { board } from './cabinGeo'
import { DOOR, FLOOR, Z_SOUTH } from './cabinDims'
import { painted, sleek } from './dressLook'

/** Middle of the door, where its hit box goes too */
export const DOOR_CENTRE: [number, number, number] = [DOOR.x, FLOOR + 0.01 + DOOR.h / 2, Z_SOUTH - 0.1]
const IRON = '#1c1f23'
/** Red paint reads darker than it is by lantern light */
const LIFT = 1.45

/** Planks painted deep red, worn to the wood at the foot, with iron straps and a ring */
export function doorParts(): Part[] {
  const random = seededRandom(31)
  const w = DOOR.w / 5
  const h = DOOR.h - 0.02
  const lengths: [number, number, string][] = [[-h / 2, -h / 6, '#4a0b10'], [-h / 6, h / 6, '#6d1017'], [h / 6, h / 2, '#7a1219']]
  const planks = Array.from({ length: 5 }, (_, i) =>
    lengths.map(([y0, y1, color]): Part => {
      const shade = (1 + (random() - 0.5) * 0.18) * LIFT
      return { shape: board(w - 0.004, y1 - y0, 0.045), color: new THREE.Color(color).multiplyScalar(shade).getStyle(), at: [(i - 2) * w, (y0 + y1) / 2, 0.02], turn: [0, 0, (random() - 0.5) * 0.006] }
    })
  )
  const straps = [-0.78, 0.0, 0.78].map((y): Part => ({ shape: box(0.62, 0.06, 0.014, 0.004), color: IRON, at: [-0.16, y, 0.032] }))
  const local: Part[] = [
    ...painted([{ shape: box(DOOR.w, h, 0.03, 0.004), color: '#2a0b0d', at: [0, 0, -0.01] }, ...planks.flat()]),
    ...sleek(straps),
    ...sleek([
      { shape: box(0.1, 0.18, 0.012, 0.004), color: IRON, at: [0.3, -0.05, 0.034] },
      { shape: new THREE.TorusGeometry(0.045, 0.008, 6, 18), color: '#4a4338', at: [0.3, -0.12, 0.05] },
      { shape: rod(0.012, 0.03, 8), color: IRON, at: [0.3, -0.05, 0.05], turn: [Math.PI / 2, 0, 0] },
    ]),
  ]
  return local.map((p) => ({ ...p, at: [(p.at?.[0] ?? 0) + DOOR_CENTRE[0], (p.at?.[1] ?? 0) + DOOR_CENTRE[1], (p.at?.[2] ?? 0) + DOOR_CENTRE[2]] }))
}

import * as THREE from 'three'
import { rod, type Part } from '../room/geometry'
import type { Solid } from './colliders'
import { fine } from './places/fineLook'
import { stone } from './places/starHillGeo'
import { kind } from './places/stoneSurface'
import { PLACES, type PlaceId } from './terrain'

export const AT = { x: -3.6, z: 10.4 } as const
export const SOLIDS: Solid[] = [{ ...AT, r: 0.12 }]
export const ARMS: PlaceId[] = ['lighthouse', 'pier', 'campfire', 'spring', 'cave', 'farm', 'elfrock', 'lake', 'telescope', 'sledhill']
export const ARM = { w: 1.3, h: 0.15 } as const
/** How far a board reaches back past the post */
export const HEEL = 0.12
/** One board's strip of the picture of names, in pixels */
export const STRIP = { w: 560, h: 74 } as const
const SNOW = '#dfe9f5'
/** No two boards were sawn from the same plank */
const BOARDS = ['#5a4532', '#4d3b2c', '#64503c', '#55432f']

/** Where each arm hangs and which way it points */
export const armsLayout = () => ARMS.map((id, i) => ({ id, up: 2.5 - i * 0.18, turn: Math.atan2(-(PLACES[id].z - AT.z), PLACES[id].x - AT.x) }))

/** A board with a pointed end, its near end at the post, saying where on the picture of names each corner lies (`row` of `rows` strips) */
export function armGeometry(row: number, rows: number): THREE.BufferGeometry {
  const { w, h } = ARM
  const shape = new THREE.Shape([[-HEEL, -h / 2], [w - 0.09, -h / 2], [w, 0], [w - 0.09, h / 2], [-HEEL, h / 2]].map(([x, y]) => new THREE.Vector2(x, y)))
  const g = new THREE.ExtrudeGeometry(shape, { depth: 0.022, bevelEnabled: true, bevelSize: 0.004, bevelThickness: 0.004, bevelSegments: 2 })
  g.translate(0, 0, -0.011)
  const p = g.attributes.position
  const uv = g.attributes.uv as THREE.BufferAttribute
  // Reads left to right on both sides; the picture counts its strips from the top
  for (let i = 0; i < p.count; i++) {
    const along = (p.getX(i) + HEEL) / (w + HEEL)
    const across = THREE.MathUtils.clamp(p.getY(i) / h + 0.5, 0.02, 0.98)
    uv.setXY(i, p.getZ(i) > 0 ? along : 1 - along, 1 - (row + 1 - across) / rows)
  }
  return g
}

/** The post, the boards nailed to it, and the snow that has settled on the top of each */
export function signParts(): Part[] {
  const arms = armsLayout()
  const boards = arms.flatMap(({ up, turn }, i): Part[] => {
    const out = (along: number, lift: number, off = 0): [number, number, number] => [Math.cos(turn) * along + Math.sin(turn) * off, up + lift, -Math.sin(turn) * along + Math.cos(turn) * off]
    return [
      fine('sign', { shape: armGeometry(i, arms.length), color: BOARDS[i % BOARDS.length], at: [0, up, 0], turn: [0, turn, 0] }),
      // Two nails either side, their heads rusted into the wood
      ...kind('iron', [-0.035, 0.035].flatMap((y) => [-1, 1].map((side): Part => ({ shape: rod(0.007, 0.006, 6), color: '#1b1d21', at: out(0.02, y, side * 0.016), turn: [Math.PI / 2, turn, 0] })))),
      { shape: stone(0.5 + (i % 3) * 0.14, 0.024, 0.034, i + 2, true), color: SNOW, at: out(0.5 + ((i * 7) % 4) * 0.1, ARM.h / 2 + 0.006), turn: [0, turn, 0] },
    ]
  })
  return [
    { shape: rod(0.055, 2.75, 14, 0.045), color: '#4a3526', at: [0, 1.3, 0] },
    { shape: stone(0.17, 0.08, 0.17, 4, true), color: SNOW, at: [0, 2.69, 0] },
    { shape: stone(0.5, 0.1, 0.44, 9, true), color: SNOW, at: [0.02, -0.02, 0.01] },
    ...boards,
  ]
}

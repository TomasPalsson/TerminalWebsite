import * as THREE from 'three'
import { box, lathe, type Part } from '../../room/geometry'
import { DECK_H } from './starHillDeck'
import { fine } from './fineLook'

const BRASS = '#a07a34'
const DARK = '#7a5a26'
const INLAY = 0.012

/** The star's outline: long points to the four winds, short ones between, valleys in between those */
function starShape(long: number, short: number, valley: number): THREE.Shape {
  const shape = new THREE.Shape()
  for (let k = 0; k < 16; k++) {
    const a = (k / 16) * Math.PI * 2 + Math.PI / 2
    const r = k % 2 ? valley : k % 4 === 0 ? long : short
    if (k === 0) shape.moveTo(Math.cos(a) * r, Math.sin(a) * r)
    else shape.lineTo(Math.cos(a) * r, Math.sin(a) * r)
  }
  shape.closePath()
  return shape
}

const flat = (shape: THREE.Shape, depth: number) => new THREE.ExtrudeGeometry(shape, { depth, bevelEnabled: false })

/** The letter N from three strokes, standing on the deck north of the rose */
function letterN(x: number, y: number, z: number): Part[] {
  const [h, w, t] = [0.26, 0.17, 0.035]
  const stroke = (dx: number, turn = 0): Part => ({ shape: box(t, INLAY, h, 0.002), color: DARK, at: [x + dx, y, z], turn: [0, turn, 0] })
  const slant = Math.atan2(w, h)
  return [stroke(-w / 2), stroke(w / 2), { ...stroke(0, slant), shape: box(t, INLAY, Math.hypot(w, h), 0.002) }]
}

/** A compass rose inlaid in brass at the middle of the deck, north (-z) as on any chart */
export function roseParts(cx: number, y: number, cz: number): Part[] {
  const top = y + DECK_H + 0.001
  const lie: [number, number, number] = [-Math.PI / 2, 0, 0]
  const ring = (inner: number, outer: number) => lathe([[inner, 0], [inner, INLAY], [outer, INLAY], [outer, 0]], 64)
  return fine('brass', [
    { shape: flat(starShape(1.5, 0.98, 0.3), INLAY), color: BRASS, at: [cx, top, cz], turn: lie },
    { shape: flat(starShape(0.62, 0.56, 0.2), INLAY), color: DARK, at: [cx, top + INLAY, cz], turn: lie },
    { shape: ring(1.6, 1.66), color: BRASS, at: [cx, top, cz] },
    { shape: ring(0.5, 0.54), color: BRASS, at: [cx, top + INLAY, cz] },
    ...letterN(cx, top, cz - 1.9),
  ])
}

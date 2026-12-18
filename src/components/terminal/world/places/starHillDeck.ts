import * as THREE from 'three'
import { box, lathe, type Part } from '../../room/geometry'
import { seededRandom } from '../../random'
import type { Deck, Solid } from '../colliders'
import { SNOW, stone, type V3 } from './starHillGeo'
import { rock } from './stoneSurface'

export const DECK_R = 2.6
export const DECK_H = 0.1
const BOARD = 0.2
const GAP = 0.014
const WOODS = ['#4a3c31', '#53443a', '#43372e', '#5a4a3d', '#4d3f34']
/** Boards walked on every night, scrubbed pale */
const WORN = ['#6a5848', '#75624f', '#62513f']
export const WALL_R = 3.4

/** The boards of a round deck, laid side by side and cut to the circle, each worn a little differently */
export function deckParts(cx: number, y: number, cz: number): { parts: Part[]; decks: Deck[] } {
  const random = seededRandom(31)
  const parts: Part[] = []
  const decks: Deck[] = []
  const step = BOARD + GAP
  for (let z = -DECK_R + BOARD / 2; z < DECK_R - 0.05; z += step) {
    const edge = Math.min(DECK_R - 0.02, Math.abs(z) + BOARD / 2)
    const length = 2 * Math.sqrt(DECK_R * DECK_R - edge * edge)
    const shift = (random() - 0.5) * 0.06
    const sag = (random() - 0.5) * 0.006
    parts.push({ shape: box(length, DECK_H, BOARD, 0.004), color: Math.abs(z) < 0.9 ? WORN[Math.floor(random() * WORN.length)] : WOODS[Math.floor(random() * WOODS.length)], at: [cx + shift, y + DECK_H / 2 + sag, cz + z], turn: [0, (random() - 0.5) * 0.012, 0] })
    decks.push({ x: cx + shift, z: cz + z, w: length, d: step, top: y + DECK_H })
  }
  return { parts, decks }
}

/** A curb of short boards round the deck's edge, and the snow banked up against it */
export function rimParts(cx: number, y: number, cz: number): Part[] {
  const random = seededRandom(7)
  const parts: Part[] = []
  // A half-round curb, a little uneven where the boards meet it
  const curb = new THREE.TorusGeometry(DECK_R + 0.05, 0.065, 6, 96)
  curb.rotateX(Math.PI / 2)
  parts.push({ shape: curb, color: WOODS[2], at: [cx, y + 0.045 + random() * 0.002, cz] })
  // Drifted snow sloping from the curb to the hill, thicker to the north where the wind comes from
  const bank = lathe([[DECK_R + 0.02, 0.02], [DECK_R + 0.06, 0.19], [DECK_R + 0.2, 0.2], [DECK_R + 0.55, 0.1], [DECK_R + 1.0, 0.0]], 64)
  parts.push({ shape: bank, color: SNOW, at: [cx, y - 0.015, cz] })
  return parts
}

const STONES = ['#5f646e', '#6c6e75', '#53575f', '#74726d', '#5c6068', '#6b665e']
/** Bearings of the wall's two ends, as angles in the x-z plane: it runs round the north side */
const WALL_FROM = -2.65
const WALL_TO = -0.5
const COURSES = 3

/**
 * A dry stone wall in a low arc against the wind, built of scanned rocks (`shapes`: woodStones' `unitShapes` of
 * rocks.glb), each a little bigger than its place so that none shows daylight; snow heaped on its top.
 */
export function wallParts(shapes: THREE.BufferGeometry[], cx: number, y: number, cz: number): { parts: Part[]; solids: Solid[]; stones: V3[] } {
  const random = seededRandom(99)
  const [parts, solids, stones]: [Part[], Solid[], V3[]] = [[], [], []]
  let i = 0
  for (let course = 0; course < COURSES; course++) {
    let a = WALL_FROM + (course % 2) * 0.09
    while (a < WALL_TO - 0.05) {
      const length = 0.3 + random() * 0.42
      const height = 0.12 + random() * 0.16
      const r = WALL_R + (random() - 0.5) * 0.11 + course * -0.025
      const mid = a + length / r / 2
      i++
      const p: V3 = [cx + Math.cos(mid) * r, y + 0.03 + course * 0.185 + height / 2, cz + Math.sin(mid) * r]
      parts.push({ shape: rock(shapes, i, [length * 0.58, height * 0.5 + 0.07, (0.3 + random() * 0.08) * 0.62]), color: STONES[Math.floor(random() * STONES.length)], at: p, turn: [(random() - 0.5) * 0.18, -mid + Math.PI / 2 + (random() - 0.5) * 0.3, (random() - 0.5) * 0.14] })
      if (course === COURSES - 1) {
        parts.push({ shape: stone(length * 0.95, 0.07 + random() * 0.04, 0.33, i + 3, true), color: SNOW, at: [p[0], p[1] + height / 2 + 0.02, p[2]], turn: [0, -mid + Math.PI / 2, (random() - 0.5) * 0.1] })
        stones.push(p)
      }
      if (course === 0) solids.push({ x: p[0], z: p[2], r: 0.3 })
      a += length / r + 0.012
    }
  }
  return { parts, solids, stones }
}


/** Snow that blew onto the deck and was not swept: in the lee of the wall, along the curb, in the corners of planks */
export function driftParts(cx: number, y: number, cz: number): Part[] {
  const random = seededRandom(52)
  return Array.from({ length: 14 }, (_, i): Part => {
    // More of it on the north side, behind the wall
    const a = -Math.PI / 2 + (random() - 0.5) * (i < 9 ? 3.2 : 6.28)
    const r = DECK_R - 0.12 - random() * 0.75
    const [w, d] = [0.35 + random() * 0.6, 0.25 + random() * 0.4]
    return { shape: stone(w, 0.04 + random() * 0.04, d, i + 40, true), color: SNOW, at: [cx + Math.cos(a) * r, y + DECK_H + 0.005, cz + Math.sin(a) * r], turn: [0, random() * 3, 0] }
  })
}

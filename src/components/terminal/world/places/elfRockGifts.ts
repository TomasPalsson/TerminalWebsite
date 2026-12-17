import * as THREE from 'three'
import { rod } from '../../room/geometry'
import { box, BRASS, ball, bake, put, ring, type Piece } from './elfRockGeo'

/** The tiny things that can lie on the stone, in the order they turn up. They have their own finish (no snow). */
const own = (pieces: Piece[]): Piece[] => pieces.map((p) => ({ ...p, win: p.win ?? (p.color === BRASS ? -2 : -4) }))

const SHAPES: Piece[][] = [
  [put(rod(0.016, 0.0035, 18), BRASS, [0, 0.002, 0], [0.05, 0, 0.03]), put(rod(0.0125, 0.0042, 18), BRASS, [0, 0.002, 0], [0.05, 0, 0.03])],
  [put(ball(0.011, 10, 8), '#c68a4e', [0, 0.012, 0], [0, 0, 0], [1, 1.25, 1]), put(ball(0.0118, 10, 6), '#8c6238', [0, 0.021, 0], [0, 0, 0], [1, 0.55, 1]), put(rod(0.0015, 0.007, 5), '#3a281a', [0, 0.03, 0])],
  [put(ring(0.0075, 0.002, 12), BRASS, [-0.015, 0.003, 0], [Math.PI / 2, 0, 0]), put(box(0.034, 0.003, 0.003, 0.001), BRASS, [0.008, 0.003, 0]), put(box(0.003, 0.003, 0.008, 0.001), BRASS, [0.019, 0.003, 0.004]), put(box(0.003, 0.003, 0.006, 0.001), BRASS, [0.014, 0.003, 0.003])],
  [put(ball(0.008, 12, 6), '#f2ecdc', [0, 0.003, 0], [0.1, 0.5, 0.15], [0.35, 0.12, 2.6]), put(rod(0.0007, 0.052, 4), '#cfc8b8', [0, 0.003, 0], [Math.PI / 2, 0, 0.1])],
  [put(rod(0.0105, 0.0035, 16), '#4aa0e8', [0, 0.002, 0]), ...[-1, 1].flatMap((a) => [-1, 1].map((b) => put(rod(0.0013, 0.004, 6), '#0f1d2c', [a * 0.0034, 0.0035, b * 0.0034])))],
  [put(ball(0.0085, 12, 9), '#ece8f4', [0, 0.0085, 0], [0, 0, 0])],
]

/** One geometry per gift, lying at the origin */
/** About as big as a thumbnail: to be found, not missed */
const SCALE: [number, number, number] = [1.6, 1.6, 1.6]

export const giftGeometries = (): THREE.BufferGeometry[] => SHAPES.map((pieces) => bake(own(pieces.map((p) => ({ ...p, m: new THREE.Matrix4().makeScale(...SCALE).multiply(p.m) })))))

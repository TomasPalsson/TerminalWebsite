import * as THREE from 'three'
import { mergeVertices, toCreasedNormals } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import type { Part } from '../../room/geometry'
import { noise2, smoothstep } from '../terrain'

type Vec3 = [number, number, number]

/** A part turned yaw-first: the order a builder thinks in, which a plain Euler cannot say */
export function put(shape: THREE.BufferGeometry, color: string, at: Vec3, turn: Vec3 = [0, 0, 0]): Part {
  const q = new THREE.Quaternion().setFromEuler(new THREE.Euler(turn[0], turn[1], turn[2], 'YXZ'))
  return { shape: shape.clone().applyMatrix4(new THREE.Matrix4().compose(new THREE.Vector3(...at), q, new THREE.Vector3(1, 1, 1))), color }
}

const ball = (detail: number) => {
  const g = new THREE.IcosahedronGeometry(1, detail)
  g.deleteAttribute('uv')
  g.deleteAttribute('normal')
  return mergeVertices(g, 1e-4)
}
/** Fine for rocks you walk up to, coarse for the many that only fill the slope */
const ROCKS: Record<number, THREE.BufferGeometry> = { 1: ball(1), 2: ball(2), 3: ball(3), 4: ball(4) }

/** A worn lump: a ball pushed about by noise so no two read the same; `squash` flattens it */
export function boulder(size: number, seed: number, squash: Vec3 = [1, 0.62, 0.85], detail = size > 1.6 ? 4 : size > 0.8 ? 3 : 2): THREE.BufferGeometry {
  const g = ROCKS[detail].clone()
  const p = g.attributes.position
  for (let i = 0; i < p.count; i++) {
    const [x, y, z] = [p.getX(i), p.getY(i), p.getZ(i)]
    const k = 1 + 0.55 * (noise2(x * 1.5 + seed, y * 1.4 + z * 1.2 + seed * 0.3) - 0.5) + 0.2 * (noise2(x * 4 + z * 3, y * 4 - seed) - 0.5)
    p.setXYZ(i, x * k * size * squash[0], y * k * size * squash[1], z * k * size * squash[2])
  }
  g.computeVertexNormals()
  // Worn smooth: only the sharpest breaks keep an edge, so low detail does not show its facets
  return detail < 4 ? toCreasedNormals(g, 1.25) : g
}

/** A hanging spike of ice, wide at the top */
export const icicle = (length: number, width = 0.035) => new THREE.CylinderGeometry(width, 0, length, 4, 1, true)

const SNOW = new THREE.Color('#dfe9f5')
/** `aSelf` of a lit window: the shader multiplies it down to an emission well above white */
const GLOW = 10

/**
 * Last coat over everything merged: snow lies on what faces up, grime runs down what does not, and
 * the painted tower gets a little self-light (`aSelf`) so it reads from far off by moon alone.
 */
export function weather(g: THREE.BufferGeometry): THREE.BufferGeometry {
  const { position: p, normal: n, color: c } = g.attributes
  const self = new Float32Array(p.count)
  const col = new THREE.Color()
  for (let i = 0; i < p.count; i++) {
    const [x, y, z] = [p.getX(i), p.getY(i), p.getZ(i)]
    col.setRGB(c.getX(i), c.getY(i), c.getZ(i))
    const hsl = { h: 0, s: 0, l: 0 }
    col.getHSL(hsl)
    if (hsl.l > 0.55 && hsl.s > 0.9) {
      // A lit window or lamp: left as it is, and bright
      self[i] = GLOW
      continue
    }
    const ice = hsl.h > 0.5 && hsl.h < 0.6 && hsl.s > 0.4 && hsl.l > 0.65
    const painted = hsl.s > 0.45 || (hsl.l > 0.6 && hsl.s < 0.2)
    // Salt and mud splashed up the foot; the streaks and flaking above are done per pixel by the material
    col.multiplyScalar(1 - 0.22 * smoothstep(2.6, 0, y))
    const lie = smoothstep(0.5, 0.82, n.getY(i) + (noise2(x * 1.9 + 11, z * 1.9) - 0.5) * 0.4)
    col.lerp(SNOW, lie * (ice ? 0.25 : 0.96))
    self[i] = (ice ? 0.45 : painted ? 1 : 0.3) * (1 - lie)
    c.setXYZ(i, col.r, col.g, col.b)
  }
  g.setAttribute('aSelf', new THREE.BufferAttribute(self, 1))
  return g
}

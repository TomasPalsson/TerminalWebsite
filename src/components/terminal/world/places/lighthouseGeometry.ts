import * as THREE from 'three'
import { mergeVertices, toCreasedNormals } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import type { Part } from '../../room/geometry'
import { SEA_LEVEL, noise2, smoothstep } from '../terrain'
import { GROUND } from './lighthouseLayout'
import { KIND, rock } from './stoneSurface'

type Vec3 = [number, number, number]

const [QUARTER, EULER] = [new THREE.Quaternion(), new THREE.Euler()]

/** A part turned yaw-first: the order a builder thinks in, which a plain Euler cannot say, so it is said over again in the order a `Part` is read */
export function put(shape: THREE.BufferGeometry, color: string, at: Vec3, turn: Vec3 = [0, 0, 0]): Part {
  const { x, y, z } = EULER.setFromQuaternion(QUARTER.setFromEuler(EULER.set(turn[0], turn[1], turn[2], 'YXZ')), 'XYZ')
  return { shape, color, at, turn: [x, y, z] }
}

/** Where a lump lies and how big: a ball pushed about by noise if it is snow or ice, a scanned rock if it is stone */
export type Lump = { size: number; seed: number; squash: Vec3; color: string; at: Vec3; yaw: number }

/** Scanned rocks standing where lumps were laid out, each pressed into its lump's size; those of size `fine` and over are made finer */
export const stones = (shapes: THREE.BufferGeometry[], lumps: Lump[], fine = Infinity): Part[] =>
  lumps.map(({ size, seed, squash, color, at, yaw }) => put(rock(shapes, seed, [size * squash[0], size * squash[1], size * squash[2]], size >= fine), color, at, [0, yaw, 0]))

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

/** `aCoat.x` of a lit lamp: the shader multiplies it down to an emission well above white */
const GLOW = 10
/** The sea, in the tower's own heights */
const SEA = SEA_LEVEL - GROUND

/**
 * Last coat over everything merged, written into `aCoat` for the shader (stoneLook.ts): the painted tower gets a
 * little light of its own so it reads from far off by moon alone, snow lies on what faces up, and towards the
 * sea the stone is wet, with no snow where the spray reaches.
 */
export function weather(g: THREE.BufferGeometry): THREE.BufferGeometry {
  const { position: p, normal: n, color: c, aCoat: coat, aLook: look } = g.attributes
  const col = new THREE.Color()
  const hsl = { h: 0, s: 0, l: 0 }
  for (let i = 0; i < p.count; i++) {
    const [x, y, z] = [p.getX(i), p.getY(i), p.getZ(i)]
    col.setRGB(c.getX(i), c.getY(i), c.getZ(i)).getHSL(hsl)
    // What was told how much to glow is left as it is; so is a lit lamp, and bright
    if (coat.getX(i) > 0) continue
    if (hsl.l > 0.55 && hsl.s > 0.9) {
      coat.setX(i, GLOW)
      continue
    }
    const ice = hsl.h > 0.5 && hsl.h < 0.6 && hsl.s > 0.4 && hsl.l > 0.65
    const painted = hsl.s > 0.45 || (hsl.l > 0.6 && hsl.s < 0.2)
    // Salt and mud splashed up the foot; the streaks and flaking above are done per pixel by the material
    col.multiplyScalar(1 - 0.22 * smoothstep(2.6, 0, y))
    const scanned = look.getZ(i) === KIND.rock
    // A box's top is all snow or none; a rock keeps its snow in the hollows and on the flats, and shows its shoulders
    const lie = smoothstep(scanned ? 0.66 : 0.5, scanned ? 0.94 : 0.82, n.getY(i) + (noise2(x * 1.9 + 11, z * 1.9) - 0.5) * (scanned ? 0.6 : 0.4)) * smoothstep(0.5, 1.4, y - SEA)
    coat.setXYZ(i, ice ? 0.45 : painted ? 1 : 0.3, ice ? 0 : lie, ice ? 0 : smoothstep(1.7, 0.4, y - SEA))
    c.setXYZ(i, col.r, col.g, col.b)
  }
  return g
}

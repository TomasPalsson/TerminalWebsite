import * as THREE from 'three'
import { mergeVertices } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { lathe, rod, type Part } from '../room/geometry'
import { seededRandom } from '../random'
import { sleek } from './places/dressLook'
import { branch, cord, fine, metred } from './places/fineLook'
import { kind } from './places/stoneSurface'

type V3 = [number, number, number]
const SNOW = '#dfe9f5'
const COAL = '#0d0e10'
const TWIG = '#4a3a2c'

/** A wave that depends only on where a point is, so the seam of a ball does not open */
const swell = (x: number, y: number, z: number, k: number, seed: number) => Math.sin(x * k + seed) * Math.sin(y * k * 0.9 + seed * 1.7) * Math.sin(z * k * 1.1 + seed * 2.3)

/**
 * A rolled ball: never round. Broad lumps where more snow stuck, flats where mittens patted it, a seam round it
 * where the roll changed direction, and a flat where it was set down.
 */
export function ball(radius: number, seed: number): THREE.BufferGeometry {
  const sphere = new THREE.SphereGeometry(1, 40, 28)
  sphere.deleteAttribute('uv')
  sphere.deleteAttribute('normal')
  const g = mergeVertices(sphere, 1e-4)
  const p = g.attributes.position
  const random = seededRandom(seed * 13 + 1)
  const pats = Array.from({ length: 7 }, () => new THREE.Vector3().setFromSphericalCoords(1, 0.5 + random() * 1.9, random() * 6.283))
  const at = new THREE.Vector3()
  for (let i = 0; i < p.count; i++) {
    at.fromBufferAttribute(p, i)
    const { x, y, z } = at
    let lump = 1 + 0.05 * swell(x, y, z, 2.6, seed) + 0.028 * swell(x, y, z, 5.3, seed + 4) + 0.012 * swell(x, y, z, 11, seed + 9)
    // A pat presses the ball flat where the hand was
    for (const pat of pats) lump = Math.min(lump, 0.985 / Math.max(at.dot(pat), 0.6))
    lump -= 0.02 * Math.exp(-(((y - 0.15 * Math.sin(x * 2 + seed)) / 0.07) ** 2))
    p.setXYZ(i, x * lump * radius, Math.max(y * lump, -0.82) * radius, z * lump * radius)
  }
  g.computeVertexNormals()
  return g
}

/** A lump of coal: a few flat faces, none the same size */
function coal(at: V3, size: number, seed: number): Part {
  const random = seededRandom(seed * 7 + 3)
  const g = new THREE.IcosahedronGeometry(size, 0)
  const p = g.attributes.position
  const corners = new Map<string, number>()
  for (let i = 0; i < p.count; i++) {
    const key = [p.getX(i), p.getY(i), p.getZ(i)].map((v) => v.toFixed(4)).join()
    if (!corners.has(key)) corners.set(key, 0.7 + random() * 0.6)
    const k = corners.get(key) as number
    p.setXYZ(i, p.getX(i) * k, p.getY(i) * k, p.getZ(i) * k * 0.8)
  }
  g.computeVertexNormals()
  return sleek({ shape: g, color: COAL, at, turn: [random() * 3, random() * 3, 0] })
}

/** A carrot from the cellar: ringed, tapering to a root hair, never straight; built along +z from its cut end */
function carrot(): Part {
  const profile: [number, number][] = [[0, 0], [0.019, 0.001]]
  for (let i = 1; i <= 16; i++) {
    const t = i / 16
    profile.push([0.024 * (1 - t) ** 0.62 * (i % 2 ? 1 : 0.93) + 0.0012, 0.004 + t * 0.2])
  }
  profile.push([0.0005, 0.222])
  const g = lathe(profile, 14)
  const p = g.attributes.position
  for (let i = 0; i < p.count; i++) p.setX(i, p.getX(i) + p.getY(i) ** 2 * 0.45)
  g.computeVertexNormals()
  return { shape: g, color: '#d9701f', at: [0, 0.165, 0.175], turn: [Math.PI / 2 - 0.05, 0, 0] }
}

/** An arm broken off a birch: it kinks at every bud, forks, and ends in three fingers */
function arm(s: number): Part[] {
  const mirror = (points: V3[]): V3[] => points.map(([x, y, z]) => [x * s, y, z])
  return fine('twig', [
    { shape: branch(mirror([[0.2, 0.88, 0], [0.33, 0.95, 0.035], [0.45, 1.0, 0.07], [0.55, 1.1, 0.05], [0.66, 1.2, 0.05]]), 0.017, 0.008), color: TWIG },
    { shape: branch(mirror([[0.55, 1.1, 0.05], [0.63, 1.12, 0.085], [0.72, 1.11, 0.11]]), 0.008, 0.003), color: TWIG },
    { shape: branch(mirror([[0.6, 1.145, 0.05], [0.6, 1.21, 0.07], [0.585, 1.275, 0.095]]), 0.007, 0.003), color: TWIG },
    { shape: branch(mirror([[0.66, 1.2, 0.05], [0.71, 1.26, 0.04], [0.735, 1.33, 0.05]]), 0.007, 0.0025), color: TWIG },
    { shape: branch(mirror([[0.66, 1.2, 0.05], [0.73, 1.215, 0.03], [0.79, 1.2, 0.02]]), 0.006, 0.0025), color: TWIG },
    { shape: branch(mirror([[0.4, 0.98, 0.055], [0.43, 1.05, 0.09], [0.425, 1.1, 0.12]]), 0.006, 0.0025), color: TWIG },
  ])
}

/** A knitted scarf: twice round the neck, one end hanging down the front with its fringe */
function scarfParts(color: string): Part[] {
  const wrap = (r: number, y: number, tilt: number): Part => {
    const shape = metred(new THREE.TorusGeometry(r, 0.04, 10, 40), Math.PI * 2 * r, Math.PI * 2 * 0.04)
    return { shape: shape.scale(1, 1, 0.8), color, at: [0, y, 0], turn: [Math.PI / 2 + tilt, 0, 0] }
  }
  const end: V3 = [0.165, 0.62, 0.3]
  const fringe = [-2, -1, 0, 1, 2].map((k): Part => ({ shape: cord([[end[0] + k * 0.012, end[1] + 0.02, end[2]], [end[0] + k * 0.016, end[1] - 0.03, end[2] + 0.004], [end[0] + k * 0.019, end[1] - 0.065, end[2] - 0.002]], 0.0045, { sides: 5, segments: 6 }), color }))
  const tail = cord([[0.09, 1.06, 0.14], [0.14, 0.98, 0.235], [0.135, 0.8, 0.292], [0.165, 0.64, 0.3]], 0.036, { sides: 10, segments: 26 })
  return fine('knit', [wrap(0.165, 1.045, 0.1), wrap(0.172, 1.085, -0.06), { shape: tail, color }, ...fringe])
}

/** The two lower balls, the buttons, the scarf and the arms */
export const bodyParts = (scarf: string): Part[] => [
  ...fine('packed', [
    { shape: ball(0.4, 1), color: SNOW, at: [0, 0.3, 0] },
    { shape: ball(0.29, 4), color: SNOW, at: [0.01, 0.83, 0] },
  ]),
  ...[0.72, 0.84, 0.95].map((y, i) => coal([0, y, 0.283 - Math.abs(y - 0.84) * 0.25], 0.024, i)),
  ...scarfParts(scarf),
  ...arm(-1),
  ...arm(1),
]

/** The head, built round the neck it turns on: eyes, a crooked smile, the carrot */
export const headParts = (): Part[] => [
  fine('packed', { shape: ball(0.2, 7), color: SNOW, at: [0, 0.17, 0] }),
  coal([-0.07, 0.225, 0.176], 0.024, 11),
  coal([0.07, 0.225, 0.176], 0.024, 12),
  ...[-0.08, -0.04, 0, 0.04, 0.08].map((x, i) => coal([x, 0.105 + x * x * 5, 0.181 - x * x * 2], 0.013, 20 + i)),
  carrot(),
]

/** A felt top hat with a ribbon, snow on its crown */
export const hatParts = (color: string): Part[] => [
  ...kind('cloth', [
    { shape: rod(0.2, 0.018, 36), color, at: [0, 0, 0] },
    { shape: rod(0.125, 0.2, 36, 0.135), color, at: [0, 0.1, 0] },
  ]),
  sleek({ shape: rod(0.129, 0.035, 36), color: '#8c1f1a', at: [0, 0.03, 0] }),
  fine('packed', { shape: rod(0.13, 0.02, 30, 0.11), color: SNOW, at: [0, 0.208, 0] }),
]

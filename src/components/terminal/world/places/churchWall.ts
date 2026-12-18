import * as THREE from 'three'
import { seededRandom } from '../../random'
import type { Part } from '../../room/geometry'
import { GATE, YARD, landAt } from './churchLayout'

type Vec3 = [number, number, number]

/**
 * The churchyard wall, in the church's frame: dry stone, laid in courses as such walls are. Flat stones, the biggest
 * at the bottom, every one laid over a joint of the course below; here and there one is missing from the top where
 * the frost has thrown it down. The stones are slabs made here, a few dozen triangles each: there are two hundred of
 * them, and a scanned rock costs ten times that.
 */

/** One stone of the wall: where its middle is, half its length, height and thickness, how it is turned, and which course it lies in */
export type WallStone = { x: number; y: number; z: number; half: Vec3; yaw: number; seed: number; course?: number; tip?: [number, number] }

/** How tall each course is, from the snow up */
export const COURSES = [0.27, 0.23, 0.2] as const
/** How far the lowest course is sunk in the snow */
const SUNK = 0.07
/** Corners of a slab's outline */
const SIDES = 7

/** The four runs of the wall as [from, to] corners, going round; the front one is broken by the gateway */
export function runs(): [[number, number], [number, number]][] {
  const { x, back, front } = YARD
  const post = GATE.half + 0.5
  return [[[post, front], [x, front]], [[x, front], [x, back]], [[x, back], [-x, back]], [[-x, back], [-x, front]], [[-x, front], [-post, front]]]
}

const [OUT, UP] = [new THREE.Vector3(), new THREE.Vector3()]

/**
 * A flat stone that fills the box of the given half sizes: an uneven outline, sides worn round, and a flat top that
 * is broken off round its edge. No underside: it lies on another stone or in the snow.
 */
export function slab([hx, hy, hz]: Vec3, seed: number): THREE.BufferGeometry {
  const random = seededRandom(seed * 13 + 7)
  // Three rings of corners (the foot, the shoulder, and the rim of the top a little inside it) and which way each faces
  const rings: Vec3[][] = [[], [], []]
  const facing: Vec3[][] = [[], [], []]
  const lean = (random() - 0.5) * 0.3
  for (let i = 0; i < SIDES; i++) {
    const a = ((i + (random() - 0.5) * 0.6) / SIDES) * Math.PI * 2
    // Squarer than round: a stone picked for building has sides
    const [c, s] = [Math.cos(a), Math.sin(a)]
    const far = 0.84 + random() * 0.16
    const [x, z] = [Math.sign(c) * Math.abs(c) ** 0.7 * hx * far, Math.sign(s) * Math.abs(s) ** 0.7 * hz * far]
    const inset = 0.7 + random() * 0.16
    rings[0].push([x * 0.9, -hy, z * 0.9])
    rings[1].push([x, hy * (0.1 + random() * 0.4), z])
    rings[2].push([x * inset, hy * (1 + lean * (x / hx)), z * inset])
    OUT.set(x / (hx * hx), 0, z / (hz * hz)).normalize()
    facing[0].push(OUT.toArray())
    facing[1].push(UP.copy(OUT).setY(0.4).normalize().toArray())
    facing[2].push(UP.copy(OUT).multiplyScalar(0.45).setY(1).normalize().toArray())
  }
  const [corners, normals]: number[][] = [[], []]
  const face = (ring: number[], at: number[]) => ring.forEach((k, n) => (corners.push(...rings[k][at[n]]), normals.push(...facing[k][at[n]])))
  for (let i = 0; i < SIDES; i++) {
    const j = (i + 1) % SIDES
    for (const low of [0, 1]) {
      face([low, low + 1, low], [i, j, j])
      face([low, low + 1, low + 1], [i, i, j])
    }
    if (i > 0 && j > 0) {
      corners.push(...rings[2][0], ...rings[2][j], ...rings[2][i])
      normals.push(0, 1, 0, 0, 1, 0, 0, 1, 0)
    }
  }
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(corners, 3))
  g.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3))
  g.userData.look = 'plain'
  return g
}

/** One course of one run: stones end to end, the first cut short on every other course so that joints do not line up */
function course(from: [number, number], to: [number, number], level: number, random: () => number): WallStone[] {
  const [[x0, z0], [x1, z1]] = [from, to]
  const far = Math.hypot(x1 - x0, z1 - z0)
  const along = Math.atan2(x1 - x0, z1 - z0) + Math.PI / 2
  const base = COURSES.slice(0, level).reduce((sum, h) => sum + h, -SUNK)
  const out: WallStone[] = []
  let d = 0
  while (far - d > 0.25) {
    let long = (level ? 0.44 : 0.58) + random() * 0.34
    if (d === 0 && level % 2) long *= 0.55
    // The last stone of a run takes what is left, rather than leave a sliver
    if (far - d - long < 0.3) long = far - d
    const k = (d + long / 2) / far
    const [x, z] = [x0 + (x1 - x0) * k + (random() - 0.5) * 0.05, z0 + (z1 - z0) * k + (random() - 0.5) * 0.05]
    const tall = COURSES[level] * (0.85 + random() * 0.4)
    const thrown = level === COURSES.length - 1 && random() < 0.14
    d += long
    if (thrown) continue
    out.push({ x, y: landAt(x, z) + base + tall / 2, z, half: [long / 2 + 0.045, tall / 2, 0.3 - level * 0.025 + (random() - 0.5) * 0.05], yaw: along + (random() - 0.5) * 0.16, seed: Math.floor(random() * 997), course: level, tip: [(random() - 0.5) * 0.1, (random() - 0.5) * 0.12] })
  }
  return out
}

/** The wall, stone by stone and course by course */
export function wallStones(): WallStone[] {
  const random = seededRandom(77)
  return runs().flatMap(([from, to]) => COURSES.flatMap((_, level) => course(from, to, level, random)))
}

/** The big stones the wall is ended and turned with: two, one on the other, at each corner and each side of the gateway */
export function cornerStones(): WallStone[] {
  const { x, back, front } = YARD
  const post = GATE.half + 0.6
  const at: [number, number][] = [[x, front], [x, back], [-x, back], [-x, front], [post, front], [-post, front]]
  return at.flatMap(([cx, cz], i) => {
    const low = landAt(cx, cz) - SUNK
    return [
      { x: cx, y: low + 0.2, z: cz, half: [0.44, 0.2, 0.42] as Vec3, yaw: i * 1.3, seed: 11 + i * 3 },
      { x: cx, y: low + 0.56, z: cz, half: [0.38, 0.17, 0.36] as Vec3, yaw: i * 1.3 + 0.5, seed: 12 + i * 3 },
    ]
  })
}

/** Stones the frost has thrown down, lying in the snow at the foot of the wall where they fell */
export function fallenStones(): WallStone[] {
  const random = seededRandom(5)
  return runs().flatMap(([[x0, z0], [x1, z1]], run) => {
    const far = Math.hypot(x1 - x0, z1 - z0)
    return Array.from({ length: Math.round(far / 4) }, (_, i) => {
      const k = (i + 0.3 + random() * 0.4) / Math.max(1, Math.round(far / 4))
      // Outwards from the yard: to the left of the way round
      const out = 0.55 + random() * 0.35
      const [x, z] = [x0 + (x1 - x0) * k - ((z1 - z0) / far) * out, z0 + (z1 - z0) * k + ((x1 - x0) / far) * out]
      return { x, y: landAt(x, z) + 0.02, z, half: [0.2 + random() * 0.1, 0.09, 0.17] as Vec3, yaw: random() * 6, seed: run * 31 + i, tip: [(random() - 0.5) * 0.5, (random() - 0.5) * 0.5] as [number, number] }
    })
  })
}

/** The heart of the wall, earth and small stuff, so that nobody sees the snow beyond through its joints */
export function wallCore(): Part[] {
  const tall = COURSES.reduce((sum, h) => sum + h, 0) - 0.14
  return runs().flatMap(([[x0, z0], [x1, z1]]) => {
    const far = Math.hypot(x1 - x0, z1 - z0)
    const count = Math.ceil(far / 0.7)
    const shape = () => Object.assign(new THREE.BoxGeometry(0.34, tall, far / count + 0.04), { userData: { look: 'plain' } })
    return Array.from({ length: count }, (_, i): Part => {
      const [x, z] = [x0 + ((x1 - x0) * (i + 0.5)) / count, z0 + ((z1 - z0) * (i + 0.5)) / count]
      return { shape: shape(), color: '#1b1c1f', at: [x, landAt(x, z) + tall / 2 - 0.08, z], turn: [0, Math.atan2(x1 - x0, z1 - z0), 0] }
    })
  })
}

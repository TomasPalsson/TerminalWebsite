import * as THREE from 'three'
import { rod, type Part } from '../../room/geometry'
import { seededRandom } from '../../random'
import type { Solid } from '../colliders'
import { FX, FZ, GATE, PEN, ground } from './farmLayout'
import { COLORS, part, shade, type Vec3 } from './farmParts'

const UP = new THREE.Vector3(0, 1, 0)
const [DIR, QUAT, EULER] = [new THREE.Vector3(), new THREE.Quaternion(), new THREE.Euler()]

/** A rod between two points, and the snow lying along its top */
function between(a: Vec3, b: Vec3, radius: number, color: string, snow: boolean): Part[] {
  const length = Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2])
  const mid: Vec3 = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2]
  DIR.set(b[0] - a[0], b[1] - a[1], b[2] - a[2]).normalize()
  const turn = EULER.setFromQuaternion(QUAT.setFromUnitVectors(UP, DIR)).toArray().slice(0, 3) as Vec3
  const out = [part(rod(radius, length, 5, radius * (0.6 + 0.35 * Math.sin(length * 7))), color, mid, turn)]
  // Snow piles along the top as a second, fatter rod
  if (snow) out.push(part(rod(radius * 1.35, length * 0.9, 5, radius * 1.3), COLORS.snow, [mid[0], mid[1] + radius * 1.1, mid[2]], turn))
  return out
}

type Post = { x: number; z: number; height: number }

/** The posts of the fold's fence, a little crooked each, with the gate's pair left standing either side of the opening */
function postsOf(random: () => number): Post[] {
  const { x0, x1, z0, z1 } = PEN
  const along = (from: number, to: number, fixed: (v: number) => [number, number]) => {
    const n = Math.round(Math.abs(to - from) / 1.7)
    return Array.from({ length: n }, (_, k) => fixed(from + ((to - from) * k) / n))
  }
  const spots = [
    ...along(x0, x1, (x) => [x, z0]),
    ...along(z0, z1, (z) => [x1, z]),
    ...along(x1, x0, (x) => [x, z1]),
    ...along(z1, z0, (z) => [x0, z]).filter(([, z]) => z < GATE.z0 - 0.1 || z > GATE.z1 + 0.1),
    [x0, GATE.z0],
    [x0, GATE.z1],
  ]
  return spots.map(([x, z]) => ({ x: x + (random() - 0.5) * 0.12, z: z + (random() - 0.5) * 0.12, height: 1.15 + random() * 0.2 }))
}

/** Which posts are neighbours along the fence: all around, except across the gate */
function neighbours(posts: Post[]): [Post, Post][] {
  const pairs: [Post, Post][] = []
  const { x0, x1, z0, z1 } = PEN
  const on = (p: Post, side: number) => Math.abs(side === 0 ? p.z - z0 : side === 1 ? p.x - x1 : side === 2 ? p.z - z1 : p.x - x0) < 0.2
  for (let side = 0; side < 4; side++) {
    const run = posts.filter((p) => on(p, side)).sort((a, b) => (side % 2 === 0 ? a.x - b.x : a.z - b.z))
    for (let k = 0; k < run.length - 1; k++) {
      const gap = side === 3 && run[k].z < GATE.z0 + 0.2 && run[k + 1].z > GATE.z1 - 0.2
      if (!gap) pairs.push([run[k], run[k + 1]])
    }
  }
  return pairs
}

/** One crooked post: leaning, with a snow cap, and a stub where a branch was */
function postParts(p: Post, random: () => number): Part[] {
  const y = ground(p.x, p.z)
  const [lx, lz] = [(random() - 0.5) * 0.1, (random() - 0.5) * 0.1]
  const color = shade(COLORS.driftwood, 0.85 + random() * 0.25)
  const out = [
    part(rod(0.062, p.height, 6, 0.048), color, [FX + p.x, y + p.height / 2 - 0.1, FZ + p.z], [lx, random() * 3, lz]),
    part(rod(0.09, 0.05, 6, 0.06), COLORS.snow, [FX + p.x + lz * p.height * 0.5, y + p.height - 0.07, FZ + p.z - lx * p.height * 0.5], [lx * 0.4, 0, lz * 0.4]),
    part(rod(0.42, 0.13, 7, 0.12), COLORS.snow, [FX + p.x, y + 0.02, FZ + p.z], [0, random() * 3, 0]),
  ]
  if (random() < 0.6) out.push(part(rod(0.016, 0.16, 5, 0.008), color, [FX + p.x + 0.08, y + 0.5 + random() * 0.5, FZ + p.z], [0, 0, -1.2]))
  return out
}

/** Three rails between each pair of posts: a driftwood fold, grey and knotted */
function railParts(pairs: [Post, Post][], random: () => number): Part[] {
  return pairs.flatMap(([a, b]) =>
    [0.34, 0.68, 1.0].flatMap((h, level) => {
      if (random() < 0.05) return []
      const sag = (random() - 0.5) * 0.08
      const end = (p: Post, k: number): Vec3 => [FX + p.x, ground(p.x, p.z) + h * (p.height / 1.2) + sag * k, FZ + p.z + (level % 2 ? 0.06 : -0.06)]
      // Snow stays on the top rail and on some of the others
      return between(end(a, 0), end(b, 1), 0.026 + random() * 0.016, shade(COLORS.driftwood, 0.8 + random() * 0.3), level === 2 || random() < 0.35)
    })
  )
}

/** A gate hung open on its post, swung back outside the fold */
function gateParts(): Part[] {
  const [hx, hz] = [PEN.x0, GATE.z0]
  const y = ground(hx, hz)
  const tip: Vec3 = [FX + hx - 1.85, y, FZ + hz - 0.5]
  const rails = [0.3, 0.64, 0.98].flatMap((h) => between([FX + hx, y + h, FZ + hz], [tip[0], y + h - 0.1, tip[2]], 0.036, COLORS.driftwoodDark, true))
  const brace = between([FX + hx, y + 0.3, FZ + hz], [tip[0], y + 0.88, tip[2]], 0.026, COLORS.driftwood, false)
  const foot = between([tip[0], y, tip[2]], [tip[0], y + 1.08, tip[2]], 0.045, COLORS.driftwood, false)
  return [...rails, ...brace, ...foot]
}

/** The fold's fence, all of it one list of parts, and what to walk around */
export function fence(): { parts: Part[]; solids: Solid[] } {
  const random = seededRandom(17)
  const posts = postsOf(random)
  const pairs = neighbours(posts)
  const parts = [...posts.flatMap((p) => postParts(p, random)), ...railParts(pairs, random), ...gateParts()]
  const solids: Solid[] = pairs.map(([a, b]) => ({ x: FX + (a.x + b.x) / 2, z: FZ + (a.z + b.z) / 2, w: Math.abs(b.x - a.x) + 0.12, d: Math.abs(b.z - a.z) + 0.12 }))
  const gatePost = (p: Post): Solid => ({ x: FX + p.x, z: FZ + p.z, r: 0.12 })
  return { parts, solids: [...solids, ...posts.map(gatePost)] }
}

import * as THREE from 'three'
import { seededRandom } from '../../random'
import { ball, pebble, put, type Piece, type Vec3 } from './elfRockGeo'
import { rod } from '../../room/geometry'

/** Where things stand, in rock space (+z is the village's front) */

/** One fern frond: an arching spine with leaflets either side; uv.y runs 0 at the root to 1 at the tip, for sway and frost */
export function frond(length: number, leaflets = 9): THREE.BufferGeometry {
  const pos: number[] = []
  const uvs: number[] = []
  const cols: number[] = []
  const root = new THREE.Color('#0c2417')
  const tip = new THREE.Color('#2f6a45')
  const c = new THREE.Color()
  const spine = (s: number): Vec3 => [length * s * (1 - 0.25 * s), length * (1.1 * s - s * s), 0]
  const tri = (a: Vec3, b: Vec3, d: Vec3, sa: number, sb: number, sd: number) => {
    for (const [p, s] of [[a, sa], [b, sb], [d, sd]] as [Vec3, number][]) {
      pos.push(...p)
      uvs.push(0, s)
      cols.push(...c.copy(root).lerp(tip, s).toArray())
    }
  }
  const steps = leaflets * 2
  for (let i = 0; i < steps; i++) {
    const [s0, s1] = [i / steps, (i + 1) / steps]
    const [a, b] = [spine(s0), spine(s1)]
    const w = 0.006 * (1 - s0)
    tri([a[0], a[1], -w], [a[0], a[1], w], [b[0], b[1], 0], s0, s0, s1)
  }
  for (let i = 0; i < leaflets; i++) {
    const s = 0.05 + (0.92 * i) / leaflets
    const [a, b] = [spine(s), spine(s + 0.07)]
    const size = 0.24 * length * Math.pow(Math.sin(Math.PI * (0.06 + 0.88 * s)), 0.7)
    for (const side of [-1, 1]) {
      const reach: Vec3 = [a[0] + size * 0.4, a[1] - size * 0.3, side * size]
      tri([a[0], a[1], 0], [b[0], b[1], 0], reach, s, s + 0.06, Math.min(1, s + 0.2))
    }
  }
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2))
  g.setAttribute('color', new THREE.Float32BufferAttribute(cols, 3))
  g.computeVertexNormals()
  return g
}

/** A crown of fronds round a root, as merged triangles with colour and uv kept */
export function fernCrown(at: Vec3, size: number, seed: number): THREE.BufferGeometry[] {
  const random = seededRandom(seed)
  const count = 6
  return Array.from({ length: count }, (_, i) => {
    const g = frond(size * (0.75 + random() * 0.5))
    g.rotateY((i / count) * Math.PI * 2 + random() * 0.5)
    g.translate(...at)
    return g
  })
}

/** Where ferns grow: clear of the path in front, thick at the rock's foot and the edges of the ring */
export function fernSpots(): { at: Vec3; size: number }[] {
  const random = seededRandom(31)
  const spots: { at: Vec3; size: number }[] = []
  for (let i = 0; i < 40 && spots.length < 16; i++) {
    const a = random() * Math.PI * 2
    const r = 2.9 + random() * 1.7
    const [x, z] = [Math.sin(a) * r * 1.1, Math.cos(a) * r * 0.95 - 0.2]
    // The way in from the wood and the flat stone are kept bare
    if (z > 1.2 && Math.abs(x) < 1.1) continue
    spots.push({ at: [x, 0, z], size: 0.2 + random() * 0.16 })
  }
  return spots
}

/** A ring of small stones round the whole rock, each a different grey and set a little askew */
export function stoneRing(): Piece[] {
  const random = seededRandom(77)
  const greys = ['#3a3b42', '#2c2d33', '#45444a', '#34363b']
  return Array.from({ length: 24 }, (_, i) => {
    const a = (i / 24) * Math.PI * 2 + (random() - 0.5) * 0.08
    const r = 4.15 + (random() - 0.5) * 0.3
    const [w, h] = [0.05 + random() * 0.07, 0.035 + random() * 0.04]
    return put(pebble(w, h, w * (0.7 + random() * 0.4), i), greys[i % 4], [Math.sin(a) * r * 1.02, h * 0.3, Math.cos(a) * r * 0.9 - 0.2], [0, random() * 6, 0])
  })
}

export type Mushroom = { at: Vec3; height: number; cap: number; note: number }

export const MUSHROOMS: Mushroom[] = [
  { at: [-2.55, 0, 1.45], height: 0.14, cap: 0.075, note: 1 },
  { at: [-2.7, 0, 1.2], height: 0.08, cap: 0.045, note: 3 },
  { at: [-2.4, 0, 1.2], height: 0.2, cap: 0.095, note: 0 },
  { at: [-2.2, 0, 1.62], height: 0.06, cap: 0.035, note: 4 },
  { at: [-2.85, 0, 1.6], height: 0.11, cap: 0.058, note: 2 },
]

/** Pale stems; the caps are in the glow mesh */
export function mushroomStems(): Piece[] {
  return MUSHROOMS.map(({ at: [x, , z], height, cap }, i) => put(rod(cap * 0.2, height, 8, cap * 0.14), '#9fb0c4', [x, height / 2, z], [(i - 2) * 0.05, 0, (2 - i) * 0.06]))
}

/** A dome of a cap with a dark underside and a few pale spots; all of it glows through the glow mesh */
export function mushroomCap({ at: [x, , z], height, cap }: Mushroom, i: number): Piece[] {
  const tilt: Vec3 = [(i - 2) * 0.05, 0, (2 - i) * 0.06]
  const top = height + cap * 0.1
  const dome = new THREE.SphereGeometry(cap, 12, 5, 0, Math.PI * 2, 0, Math.PI / 2)
  const spots = [0, 2.1, 4.2].map((a, k) => put(ball(cap * 0.13, 5, 3), '#d9ecff', [x + Math.cos(a + i) * cap * 0.5, top + cap * (0.62 - k * 0.04), z + Math.sin(a + i) * cap * 0.5], tilt))
  return [put(dome, '#4a9cff', [x, top, z], tilt, [1, 0.8, 1]), put(new THREE.CircleGeometry(cap, 12), '#0b2f66', [x, top - 0.002, z], [Math.PI / 2 + tilt[0], 0, tilt[2]]), ...spots]
}

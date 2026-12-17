import * as THREE from 'three'
import { box, rod, tube, type Part } from '../../room/geometry'
import { seededRandom } from '../../random'
import { APEX, CRYSTALS, CZ, FLOOR, HALF, LAMP_AT, MOUTH, POOL } from './iceCaveLayout'

/** Everything small in the cave: the frozen frame of the mouth, stones round the pool, drifts of snow, the lantern on its chain */

const SNOW = '#dfe9f5'
const STONES = ['#1c2027', '#242830', '#2b2f37', '#191c22']

/** A rounded pebble: a sphere pushed about, its normals left smooth */
function stone(w: number, h: number, d: number, seed: number): THREE.BufferGeometry {
  const random = seededRandom(seed)
  const g = new THREE.IcosahedronGeometry(1, 1)
  const p = g.attributes.position
  const bumps = Array.from({ length: 6 }, () => [random() - 0.5, random() - 0.5, random() - 0.5, 0.12 + random() * 0.14])
  for (let i = 0; i < p.count; i++) {
    const [x, y, z] = [p.getX(i), p.getY(i), p.getZ(i)]
    let k = 1
    for (const [bx, by, bz, a] of bumps) k += a * (x * bx + y * by + z * bz)
    p.setXYZ(i, x * k * w, y * k * h * (y < 0 ? 0.6 : 1), z * k * d)
  }
  const n = g.attributes.normal
  for (let i = 0; i < n.count; i++) n.setXYZ(i, n.getX(i) / w, n.getY(i) / h, n.getZ(i) / d)
  return g
}

/** Pushes a skin in and out along its normals, so rolled ice looks poured and not turned */
function lumpy(g: THREE.BufferGeometry, amount: number, seed: number): THREE.BufferGeometry {
  const [p, n] = [g.attributes.position, g.attributes.normal]
  for (let i = 0; i < p.count; i++) {
    const [x, y, z] = [p.getX(i), p.getY(i), p.getZ(i)]
    const k = amount * (Math.sin(x * 3.1 + y * 5.3 + z * 4.1 + seed) * 0.5 + Math.sin(y * 11.7 + z * 9.3 + seed * 2) * 0.3 + Math.sin(x * 23 + y * 19 + z * 27 + seed * 3) * 0.2)
    p.setXYZ(i, x + n.getX(i) * k, y + n.getY(i) * k, z + n.getZ(i) * k)
  }
  return g
}

/** The arch lip: a roll of rime ice following the mouth, thickest on top */
function mouthRim(): Part[] {
  const pts: [number, number, number][] = []
  for (let i = 0; i <= 28; i++) {
    const th = (Math.PI * i) / 28
    const [c, s] = [Math.cos(th), Math.sin(th)]
    pts.push([MOUTH - 0.14, FLOOR - 0.1 + (APEX + 0.3) * s ** 0.77, CZ - (HALF + 0.28) * Math.sign(c) * Math.abs(c) ** 0.77])
  }
  const snow = pts.map(([x, y, z]): [number, number, number] => [x - 0.04, y + 0.17, z])
  return [
    { shape: lumpy(tube(pts, 0.25, 12, 90), 0.15, 3), color: '#8ea7c0' },
    { shape: lumpy(tube(snow.slice(3, 26), 0.2, 10, 70), 0.11, 7), color: SNOW },
  ]
}

/** Stones round the pool, each wearing frost, and rubble along the walls */
function stones(): Part[] {
  const random = seededRandom(31)
  const parts: Part[] = []
  // Strewn, not strung: uneven gaps, some stones missing, some heaped two deep, sizes from grit to loaf
  let a = 0
  for (let i = 0; i < 30; i++) {
    a += 0.1 + random() * 0.3
    if (a > Math.PI * 2 - 0.05) break
    if (random() < 0.16) continue
    const off = random() < 0.3 ? 0.3 + random() * 0.2 : 0.1 + random() * 0.12
    const [x, z] = [POOL.x + Math.cos(a) * (POOL.a + off), POOL.z + Math.sin(a) * (POOL.b + off)]
    const w = 0.06 + random() * random() * 0.26
    const h = w * (0.5 + random() * 0.5)
    parts.push({ shape: stone(w, h, w * (0.7 + random() * 0.3), 50 + i), color: STONES[i % 4], at: [x, FLOOR + 0.03, z], turn: [0, -a + random(), 0] })
    if (random() > 0.55) parts.push({ shape: stone(w * 0.8, 0.025, w * 0.7, 80 + i), color: SNOW, at: [x, FLOOR + 0.02 + h * 0.85, z], turn: [0, -a, 0] })
  }
  for (let i = 0; i < 18; i++) {
    const x = MOUTH + 0.6 + random() * 8
    const side = i % 2 ? 1 : -1
    const w = 0.12 + random() * 0.28
    const z = CZ + side * (HALF - 0.12 - random() * 0.35)
    parts.push({ shape: stone(w, 0.1 + random() * 0.18, w * 0.8, 120 + i), color: STONES[i % 4], at: [x, FLOOR + 0.03, z], turn: [0, random() * 3, 0] })
  }
  return parts
}

/** Dark stones in the crystals' lap */
function crystalFoot(): Part[] {
  const random = seededRandom(99)
  return Array.from({ length: 10 }, (_, i): Part => {
    const c = CRYSTALS[i % 7]
    const a = random() * Math.PI * 2
    const near = c.r * (1.9 + random() * 1.3)
    const w = 0.1 + random() * 0.16
    return { shape: stone(w, w * 0.8, w, 300 + i), color: STONES[i % 4], at: [c.x + Math.cos(a) * near, FLOOR + 0.02, c.z + Math.sin(a) * near] }
  })
}

/** Snow blown in at the mouth, lying on what faces up */
function drifts(): Part[] {
  const random = seededRandom(58)
  const out: Part[] = []
  for (let i = 0; i < 8; i++) {
    const side = i % 2 ? 1 : -1
    const x = MOUTH + 0.1 + random() * 3.2
    const z = CZ + side * (0.9 + random() * 1.0) + (random() - 0.5) * 0.5
    out.push({ shape: stone(0.5 + random() * 0.6, 0.1 + random() * 0.07, 0.4 + random() * 0.4, 400 + i), color: SNOW, at: [x, FLOOR + 0.02, z], turn: [0, random() * 3, 0] })
  }
  return out
}

/** The lantern, hanging on a chain from the roof */
function lantern(): Part[] {
  const [x, y, z] = LAMP_AT
  const iron = '#0f1115'
  const posts = [[-1, -1], [-1, 1], [1, -1], [1, 1]].map(([a, b]): Part => ({ shape: rod(0.007, 0.3, 6), color: iron, at: [x + a * 0.075, y, z + b * 0.075] }))
  const links = Array.from({ length: 6 }, (_, i): Part => ({ shape: rod(0.007, 0.05, 5), color: iron, at: [x, y + 0.27 + i * 0.05, z], turn: [i % 2 ? Math.PI / 2 : 0, 0, 0] }))
  return [
    ...posts,
    ...links,
    { shape: rod(0.12, 0.04, 6, 0.02), color: iron, at: [x, y + 0.2, z], turn: [0, Math.PI / 6, 0] },
    { shape: box(0.18, 0.025, 0.18, 0.008), color: iron, at: [x, y - 0.165, z] },
    { shape: rod(0.045, 0.04, 8), color: '#7a6a4a', at: [x, y - 0.13, z] },
  ]
}

export const rockParts = (): Part[] => [...mouthRim(), ...stones(), ...crystalFoot(), ...drifts(), ...lantern()]

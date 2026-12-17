import * as THREE from 'three'
import { mergeGeometries, mergeVertices } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { mergeParts, type Part } from '../../room/geometry'
import { SLABS, outerStones, poolRadius, ringStones, slabAt, snowLips, type Stone } from './springShape'

export const SNOW = '#dfe9f5'

/** A rounded, slightly lumpy blob: a pebble, a boulder or a drift, depending on how it is scaled */
export function lumpy(seed: number, sx = 1, sy = 1, sz = 1, flat = 1): THREE.BufferGeometry {
  const big = Math.max(sx, sy, sz) > 0.3
  const sphere = new THREE.SphereGeometry(1, big ? 22 : 10, big ? 11 : 6)
  sphere.deleteAttribute('uv')
  sphere.deleteAttribute('normal')
  const g = mergeVertices(sphere)
  const p = g.attributes.position
  for (let i = 0; i < p.count; i++) {
    const [x, y, z] = [p.getX(i), p.getY(i), p.getZ(i)]
    const k = 1 + 0.1 * Math.sin(3.1 * x + seed) * Math.sin(2.7 * y + seed * 1.7) + 0.08 * Math.sin(4.3 * z + seed * 2.3 + x * 2) + 0.05 * Math.sin(7.1 * x + seed * 3) * Math.sin(6.3 * z + seed)
    p.setXYZ(i, x * k * sx, Math.min(y * k, flat) * sy, z * k * sz)
  }
  g.computeVertexNormals()
  return g
}

const WET_EDGE = new THREE.Color('#14181c')
const WET_FAR = new THREE.Color('#1e2429')
const MELT = new THREE.Color('#aab8c4')

/** Wet dark ground from the water's edge outwards, thinning to snow: the melt line, as a ring that follows the pool */
function meltRing(y: number): THREE.BufferGeometry {
  const [rings, seg] = [5, 72]
  const pos: number[] = []
  const col: number[] = []
  const c = new THREE.Color()
  for (let r = 0; r <= rings; r++) {
    const t = r / rings
    for (let s = 0; s <= seg; s++) {
      const a = (s / seg) * Math.PI * 2
      // The outer edge wanders so no two lips end alike
      const reach = 1.05 + 0.3 * Math.sin(a * 3 + 1) + 0.15 * Math.sin(a * 7)
      const d = poolRadius(a) - 0.1 + t * (reach + 0.1)
      pos.push(Math.cos(a) * d, y, Math.sin(a) * d)
      c.copy(WET_EDGE).lerp(WET_FAR, Math.min(1, t * 1.6)).lerp(MELT, Math.max(0, (t - 0.55) / 0.45) ** 1.5)
      col.push(c.r, c.g, c.b)
    }
  }
  const index: number[] = []
  for (let r = 0; r < rings; r++) {
    for (let s = 0; s < seg; s++) {
      const a = r * (seg + 1) + s
      index.push(a, a + 1, a + seg + 1, a + 1, a + seg + 2, a + seg + 1)
    }
  }
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3))
  g.setIndex(index)
  g.computeVertexNormals()
  const flat = g.toNonIndexed()
  const n = flat.attributes.normal
  for (let i = 0; i < n.count; i++) n.setXYZ(i, 0, 1, 0)
  flat.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(n.count * 2), 2))
  return flat
}

const stonePart = (s: Stone): Part => ({ shape: lumpy(s.seed, s.sx, s.sy, s.sz), color: s.tint, at: [s.x, s.y, s.z], turn: [0, s.turn, 0] })

/** Dark wet stones: the ring, the steps and the melt line, one geometry */
export function stoneGeometry(): THREE.BufferGeometry {
  const slabs = SLABS.map(([, h, w, d], k): Part => {
    const { x, z, turn } = slabAt(k)
    // Flat-topped river slabs, each a little askew; the top lands at `h`
    const half = (h + 0.1) / 1.7
    return { shape: lumpy(60 + k * 4, w / 2, half, d / 2, 0.7), color: ['#6b727d', '#5b626d', '#4b525c'][k], at: [x, h - 0.7 * half, z], turn: [0, turn + (k - 1) * 0.12, 0] }
  })
  const parts = mergeParts([...ringStones().map(stonePart), ...outerStones().map(stonePart), ...slabs])
  return mergeGeometries([parts, meltRing(0.035)], false)
}

/** What lies on the snow side: the lips, and caps on the scattered stones */
export function snowParts(): Part[] {
  const lips = snowLips().map((l): Part => ({ shape: lumpy(l.seed, l.sx, l.sy, l.sz), color: SNOW, at: [l.x, l.sy * 0.15, l.z], turn: [0, l.turn, 0] }))
  const caps = outerStones().map((s): Part => ({ shape: lumpy(s.seed + 1, s.sx * 0.85, s.sy * 0.5, s.sz * 0.75), color: SNOW, at: [s.x, s.y + s.sy * 0.75, s.z], turn: [0, s.turn, 0] }))
  return [...lips, ...caps]
}

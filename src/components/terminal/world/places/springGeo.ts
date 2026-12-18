import * as THREE from 'three'
import { mergeGeometries, mergeVertices } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import type { Part } from '../../room/geometry'
import { noise2, smoothstep } from '../terrain'
import { SLABS, STEPS, WATER, apart, outerStones, poolRadius, ringStones, slabAt, type Stone } from './springShape'
import { KIND, mergeKinds, rock } from './stoneSurface'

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

/**
 * How far from the water the warmth keeps the ground bare, by direction: it wanders, so no two stretches of the
 * snow's edge end alike, and the way in from the steps is trodden clear.
 */
export const meltEdge = (a: number) => 1.05 + 0.3 * Math.sin(a * 3 + 1) + 0.15 * Math.sin(a * 7) + 0.7 * Math.exp(-((apart(a, STEPS) / 0.45) ** 2))

/** How far outside the water's edge a point lies (inside is negative), and in which direction from the middle */
const fromWater = (x: number, z: number): [number, number] => {
  const a = Math.atan2(z, x)
  return [Math.hypot(x, z) - poolRadius(a), a]
}

/** How far out the ground round the pool is drawn, by direction; past that it is the land's own snow */
const reach = (a: number) => 2.9 + 0.35 * Math.sin(a * 4 + 2) + 0.2 * Math.sin(a * 9)
const GRAVEL = new THREE.Color('#34373c')
const MOSS = new THREE.Color('#46562a')

/**
 * How high the ground stands at a distance from the water: a low rim of its own deposit that holds the pool in,
 * bare earth as far as the warmth reaches, then the snow's edge, a bank that sinks back into the land.
 */
export function groundHeight(d: number, a: number, lumps = 0.5): number {
  const rim = 0.095 * smoothstep(-0.12, 0.02, d) * smoothstep(0.75, 0.22, d)
  const bank = (0.05 + 0.05 * lumps) * smoothstep(meltEdge(a) - 0.1, meltEdge(a) + 0.4, d)
  const out = smoothstep(reach(a) - 1.5, reach(a), d)
  return (0.03 + rim + bank + 0.02 * (lumps - 0.5)) * (1 - out) - 0.04 * out
}

/**
 * The ground round the pool, as a ring that follows its outline: wet gravel and moss where the warmth has melted
 * the snow back, the snow lying beyond. Its colours are the bare ground's; `aCoat` says where snow and water are.
 */
export function groundGeometry(): THREE.BufferGeometry {
  const [rings, seg] = [18, 96]
  const [pos, col, coat]: number[][] = [[], [], []]
  const c = new THREE.Color()
  for (let r = 0; r <= rings; r++) {
    // Finer near the water, where the rim is
    for (let s = 0; s <= seg; s++) {
      const a = (s / seg) * Math.PI * 2
      const d = -0.14 + (reach(a) + 0.14) * (r / rings) ** 1.35
      const far = poolRadius(a) + d
      const [x, z] = [Math.cos(a) * far, Math.sin(a) * far]
      pos.push(x, groundHeight(d, a, noise2(x * 2.3 + 5, z * 2.3)), z)
      const grown = smoothstep(0.42, 0.62, noise2(x * 1.6 + 31, z * 1.6 + 7)) * smoothstep(0.3, 0.7, d)
      c.copy(GRAVEL).lerp(MOSS, grown)
      col.push(c.r, c.g, c.b)
      coat.push(0, smoothstep(meltEdge(a) - 0.25, meltEdge(a) + 0.3, d), smoothstep(1.1, 0.25, d) * (1 - 0.6 * grown))
    }
  }
  const index: number[] = []
  for (let r = 0; r < rings; r++) {
    for (let s = 0; s < seg; s++) {
      const k = r * (seg + 1) + s
      index.push(k, k + 1, k + seg + 1, k + 1, k + seg + 2, k + seg + 1)
    }
  }
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3))
  g.setAttribute('aCoat', new THREE.Float32BufferAttribute(coat, 3))
  g.setAttribute('aLook', new THREE.Float32BufferAttribute(new Float32Array((pos.length / 3) * 3), 3))
  g.setIndex(index)
  g.computeVertexNormals()
  // Where the ring closes, both ends lean the same way
  const n = g.attributes.normal
  for (let r = 0; r <= rings; r++) n.setXYZ(r * (seg + 1) + seg, n.getX(r * (seg + 1)), n.getY(r * (seg + 1)), n.getZ(r * (seg + 1)))
  return g.toNonIndexed()
}

const stonePart = (shapes: THREE.BufferGeometry[], s: Stone, i: number): Part => ({ shape: rock(shapes, i, [s.sx, s.sy, s.sz]), color: s.tint, at: [s.x, s.y, s.z], turn: [0, s.turn, 0] })

/** A scanned rock sawn off level: a step with a flat top at `top` of its half height, its outline its own */
function slab(shapes: THREE.BufferGeometry[], which: number, half: [number, number, number], top: number): THREE.BufferGeometry {
  const g = rock(shapes, which, half)
  const { position, normal } = g.attributes
  for (let i = 0; i < position.count; i++) {
    if (position.getY(i) < top * half[1]) continue
    position.setY(i, top * half[1])
    normal.setXYZ(i, 0, 1, 0)
  }
  return g
}

/** The ring of stones, those strewn outside it and the steps: scanned rocks standing where the layout says */
export function stoneParts(shapes: THREE.BufferGeometry[]): Part[] {
  const slabs = SLABS.map(([, h, w, d], k): Part => {
    const { x, z, turn } = slabAt(k)
    // Flat-topped river slabs, each a little askew; the top lands at `h`
    const half = (h + 0.1) / 1.7
    return { shape: slab(shapes, k + 3, [w / 2, half, d / 2], 0.7), color: ['#6b727d', '#5b626d', '#4b525c'][k], at: [x, h - 0.7 * half, z], turn: [0, turn + (k - 1) * 0.12, 0] }
  })
  return [...ringStones().map((s, i) => stonePart(shapes, s, i)), ...outerStones().map((s, i) => stonePart(shapes, s, i + 2)), ...slabs]
}

/**
 * Says where snow and water are on everything built (`aCoat`): stone is wet towards the pool and under its level,
 * and snow lies on stones only out where the ground keeps its own.
 */
export function coated(g: THREE.BufferGeometry): THREE.BufferGeometry {
  const { position: p, normal: n, aLook: look, aCoat: coat } = g.attributes
  for (let i = 0; i < p.count; i++) {
    if (look.getZ(i) !== KIND.rock) continue
    const [x, y, z] = [p.getX(i), p.getY(i), p.getZ(i)]
    const [d, a] = fromWater(x, z)
    const lie = smoothstep(0.45, 0.8, n.getY(i) + (noise2(x * 3.1 + 11, z * 3.1) - 0.5) * 0.4)
    coat.setY(i, lie * smoothstep(meltEdge(a) - 0.3, meltEdge(a) + 0.2, d))
    coat.setZ(i, Math.max(smoothstep(1.2, 0.3, d), smoothstep(WATER + 0.12, WATER, y)))
  }
  return g
}

/** All that stands still round the pool as one geometry: the ground, the stones, and what was built and left there */
export function stillGeometry(shapes: THREE.BufferGeometry[], built: Part[]): THREE.BufferGeometry {
  return mergeGeometries([groundGeometry(), coated(mergeKinds([...stoneParts(shapes), ...built]))], false)
}

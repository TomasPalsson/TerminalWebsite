/**
 * The land outside, as one function of position: the mesh, the walker, the water's edge and every prop ask it.
 * Coordinates are the room's own: the cabin stands around the origin, its window looks north (-z) over the
 * fjord and its door opens south (+z). Metres.
 */

export const SEA_LEVEL = -5.4
/** Ground around the cabin, a step below its floor */
export const YARD = -0.98
/** How far the land goes; hills close it off, the fjord closes the north */
export const WORLD_RADIUS = 128

export type PlaceId =
  | 'cabin' | 'campfire' | 'spring' | 'telescope' | 'sledhill' | 'lake' | 'forest' | 'elfrock' | 'farm' | 'cave' | 'pier' | 'lighthouse'

type Place = { x: number; z: number; /** Level ground out to about here */ r: number; name: string }

export const PLACES: Record<PlaceId, Place> = {
  cabin: { x: 0, z: 2.2, r: 11, name: 'The cabin' },
  campfire: { x: -15, z: -13, r: 6, name: 'Campfire' },
  spring: { x: 27, z: -14, r: 8, name: 'Hot spring' },
  telescope: { x: -29, z: 25, r: 5, name: 'Star hill' },
  sledhill: { x: -66, z: 50, r: 7, name: 'Sledging hill' },
  lake: { x: -14, z: 66, r: 21, name: 'Frozen lake' },
  forest: { x: 52, z: 42, r: 4, name: 'The wood' },
  elfrock: { x: 66, z: 60, r: 6, name: 'Elf rock' },
  farm: { x: 31, z: 17, r: 11, name: 'The farm' },
  cave: { x: 77, z: -20, r: 8, name: 'Ice cave' },
  pier: { x: 6, z: -41, r: 5, name: 'The pier' },
  lighthouse: { x: -62, z: -50, r: 8, name: 'Lighthouse' },
}

/** [x, z, height, radius] of every rise worth naming */
const HILLS: [number, number, number, number][] = [
  [-29, 25, 6.5, 13], [-66, 50, 17, 26], [94, -22, 15, 21], [66, 60, 4, 14], [-95, -8, 14, 26], [40, 92, 12, 26], [-60, 102, 10, 24], [-24, -2, 1.4, 9], [14, 30, 1.8, 10],
  // Not a rise: the hollow the waterfall has dug at its foot (places/fossLayout.ts)
  [-85, -34.6, -2.9, 3.4],
]

const clamp01 = (v: number) => Math.min(1, Math.max(0, v))
export const smoothstep = (lo: number, hi: number, v: number) => {
  const t = clamp01((v - lo) / (hi - lo))
  return t * t * (3 - 2 * t)
}
const mix = (a: number, b: number, k: number) => a + (b - a) * k

const hash = (x: number, z: number) => {
  const h = Math.imul(Math.imul(x, 374761393) ^ Math.imul(z, 668265263), 1274126177)
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296
}

/** Smooth noise, 0..1, one bump per unit */
export function noise2(x: number, z: number): number {
  const [i, j] = [Math.floor(x), Math.floor(z)]
  const [u, v] = [smoothstep(0, 1, x - i), smoothstep(0, 1, z - j)]
  return mix(mix(hash(i, j), hash(i + 1, j), u), mix(hash(i, j + 1), hash(i + 1, j + 1), u), v)
}

/** Where the beach runs: z of the waterline at each x */
export const shoreAt = (x: number) => -42 + 5 * Math.sin(x * 0.043) + 3 * Math.sin(x * 0.11 + 1.3)

/** Sharp ridges and gullies, 0..1, for ground nobody walks on */
function crags(x: number, z: number): number {
  let [sum, size, scale] = [0, 0.6, 0.032]
  for (let i = 0; i < 4; i++) {
    sum += size * (1 - Math.abs(2 * noise2(x * scale + i * 17, z * scale - i * 9) - 1)) ** 2
    size *= 0.42
    scale *= 2.1
  }
  return sum
}

function rawHeight(x: number, z: number): number {
  const inland = z - shoreAt(x)
  let h = inland < 0 ? SEA_LEVEL - 0.15 - Math.min(5, -inland * 0.22) : mix(SEA_LEVEL - 0.15, YARD, smoothstep(0, 30, inland))
  // The lighthouse has a headland of its own, joined to the shore
  const point = smoothstep(26, 9, Math.hypot(x - PLACES.lighthouse.x, (z - PLACES.lighthouse.z) * 0.8))
  h = mix(h, SEA_LEVEL + 4.6, point)
  const land = clamp01(smoothstep(0, 24, inland) + point * 0.3)
  h += land * ((noise2(x * 0.045 + 7, z * 0.045) - 0.5) * 4.2 + (noise2(x * 0.14, z * 0.14 + 3) - 0.5) * 1.1)
  for (const [hx, hz, top, r] of HILLS) {
    const d2 = ((x - hx) ** 2 + (z - hz) ** 2) / (r * r)
    if (d2 < 6) h += top * Math.exp(-d2 * 1.6) * clamp01(land + 0.2)
  }
  // Closed in by higher ground everywhere but to the north
  const edge = Math.hypot(x, z)
  const rim = land * smoothstep(WORLD_RADIUS - 24, WORLD_RADIUS + 12, edge)
  return rim > 0 ? h + rim * (10 + crags(x, z) * 24) : h
}

const LEVELS = Object.entries(PLACES).map(([id, p]) => ({ ...p, level: id === 'cabin' ? YARD : rawHeight(p.x, p.z) }))

/** Height of the ground, flattened where something stands */
export function groundAt(x: number, z: number): number {
  let h = rawHeight(x, z)
  for (const p of LEVELS) {
    const d = Math.hypot(x - p.x, z - p.z)
    if (d < p.r * 1.8) h = mix(p.level, h, smoothstep(p.r * 0.8, p.r * 1.8, d))
  }
  return h
}

/** Level of the flat ground at a place */
export const levelOf = (id: PlaceId) => groundAt(PLACES[id].x, PLACES[id].z)

/** Which way the ground falls at a point: dx and dz of its height */
export function slopeAt(x: number, z: number, e = 0.6): [number, number] {
  return [(groundAt(x + e, z) - groundAt(x - e, z)) / (2 * e), (groundAt(x, z + e) - groundAt(x, z - e)) / (2 * e)]
}

/** The place someone is at, or null in between */
export function placeAt(x: number, z: number): PlaceId | null {
  const found = (Object.entries(PLACES) as [PlaceId, Place][]).find(([, p]) => Math.hypot(x - p.x, z - p.z) < p.r * 1.25)
  return found ? found[0] : null
}

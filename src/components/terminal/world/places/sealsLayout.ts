import { SEA_LEVEL, groundAt, noise2, smoothstep } from '../terrain'

/**
 * The skerry: a few low wave-worn rocks west of the pier, a dozen metres off the beach and off the boards, so the
 * seals on it can be watched from both and reached from neither. Everything here is in the world's own metres;
 * heights are above the sea.
 */
export const SKERRY = { x: -8.5, z: -52.5 }
/** No rock beyond this far from the middle */
export const REACH = 6.5

/** One rock: where its middle is from the skerry's, half its length and width, how high its flat top is, how it is turned */
type Lump = { x: number; z: number; a: number; b: number; top: number; turn: number }

const LUMPS: Lump[] = [
  { x: 0, z: 0, a: 3.5, b: 1.9, top: 0.66, turn: 0.22 },
  { x: -3.1, z: 1.1, a: 2.0, b: 1.35, top: 0.5, turn: -0.5 },
  { x: 3.5, z: -0.9, a: 2.1, b: 1.45, top: 0.47, turn: 0.7 },
  { x: 1.3, z: 2.6, a: 0.9, b: 0.6, top: 0.3, turn: 0.1 },
  { x: -1.6, z: -2.7, a: 0.8, b: 0.55, top: 0.34, turn: 1.2 },
]

export type Lie = 'watch' | 'banana' | 'flat' | 'side'

/** Where a seal lies and what kind of seal it is. `nerve` is how near somebody may come before it lifts its head; `bed` is the height of the flat place worn under it. */
export type Berth = { x: number; z: number; yaw: number; lie: Lie; size: number; tint: string; nerve: number; bed: number }

export const BERTHS: Berth[] = [
  { x: SKERRY.x - 0.9, z: SKERRY.z - 0.15, yaw: 0.55, lie: 'watch', size: 1.12, tint: '#c9c5c0', nerve: 26, bed: 0.62 },
  { x: SKERRY.x + 1.35, z: SKERRY.z + 0.25, yaw: -2.1, lie: 'banana', size: 0.98, tint: '#a8a29a', nerve: 20, bed: 0.62 },
  { x: SKERRY.x - 3.1, z: SKERRY.z + 1.15, yaw: 1.85, lie: 'flat', size: 1.04, tint: '#8f8a86', nerve: 13.5, bed: 0.47 },
  { x: SKERRY.x + 3.6, z: SKERRY.z - 0.95, yaw: -0.8, lie: 'side', size: 0.8, tint: '#e2dcd2', nerve: 16, bed: 0.45 },
]

/** How far down the rock goes where there is none: the sea bed is not drawn */
const DEEP = -1.4
/** How thick the beds of the stone are */
const BED = 0.17

function lumpAt(l: Lump, dx: number, dz: number, ragged: number): number {
  const [c, s] = [Math.cos(l.turn), Math.sin(l.turn)]
  const [u, v] = [(dx - l.x) * c - (dz - l.z) * s, (dx - l.x) * s + (dz - l.z) * c]
  const q = Math.hypot(u / l.a, v / l.b) * ragged
  // Flat on top, a little higher towards one end, then steeply down into the water
  const crown = l.top * (1 - 0.12 * q * q + 0.1 * (u / l.a))
  return crown - (l.top - DEEP) * smoothstep(0.78, 1.34, q)
}

/** Height of the rock above the sea at a point of the world; well below zero where there is only water */
export function rockAt(x: number, z: number): number {
  const [dx, dz] = [x - SKERRY.x, z - SKERRY.z]
  if (Math.hypot(dx, dz) > REACH) return DEEP
  const ragged = 1 + 0.3 * (noise2(dx * 0.7 + 40, dz * 0.7 + 9) - 0.5) + 0.2 * (noise2(dx * 2.6 + 4, dz * 2.6 + 17) - 0.5)
  let h = DEEP
  for (const lump of LUMPS) h = Math.max(h, lumpAt(lump, dx, dz, ragged))
  h += (noise2(dx * 1.1 + 3, dz * 1.1) - 0.5) * 0.14
  // Bedded stone: it breaks off in slabs, so it stands in steps with flat treads
  const beds = h / BED + (noise2(dx * 0.5 + 60, dz * 0.5) - 0.5)
  const tread = Math.floor(beds)
  h = (tread + smoothstep(0.68, 0.94, beds - tread)) * BED - (noise2(dx * 0.5 + 60, dz * 0.5) - 0.5) * BED
  // Where a seal lies the stone is level: generations of them have lain there
  for (const b of BERTHS) h += (b.bed - h) * smoothstep(1.15, 0.65, Math.hypot(x - b.x, z - b.z))
  return h + (noise2(dx * 3.7, dz * 3.7 + 5) - 0.5) * 0.03
}

/** Water a seal can swim in: clear of the rock, of the beach and of the pier's side of the bay */
export function afloat(x: number, z: number): boolean {
  return rockAt(x, z) < -0.5 && groundAt(x, z) < SEA_LEVEL - 0.9 && x < 1.5
}

/** The nearest way into the water from a point on the rock: where the rock goes under, and which way that is */
export function edgeFrom(x: number, z: number): { x: number; z: number; yaw: number } {
  let best = { x, z, yaw: 0 }
  let least = Infinity
  for (let k = 0; k < 24; k++) {
    const yaw = (k / 24) * Math.PI * 2
    let d = 0
    while (d < REACH && rockAt(x + Math.sin(yaw) * d, z + Math.cos(yaw) * d) > 0.04) d += 0.1
    // Only a way that leads to open water, not into a cleft between two rocks
    const [ox, oz] = [x + Math.sin(yaw) * (d + 1.4), z + Math.cos(yaw) * (d + 1.4)]
    if (d < least && rockAt(ox, oz) < -0.5) {
      least = d
      best = { x: x + Math.sin(yaw) * d, z: z + Math.cos(yaw) * d, yaw }
    }
  }
  return best
}

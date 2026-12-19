/**
 * The arena's ground: rolling hills and dips, different every run. One shared seed so the simulation (where feet
 * and enemies stand) and the picture (the floor mesh, also seen through the room's portal) always agree.
 *
 * The seed changes only on a retry, never on entering: the first run is the ground the portal already showed.
 * Flat where it has to be: around the start (so the step through the portal is level), on the jump pads, and at the
 * edge, where the floor meets the wall.
 */
import { ARENA } from './types'

export const terrain = { seed: 1 }

/** Highest a hill gets, metres */
export const HILL = 3.2
/** Where a run starts, which stays flat */
const START = { x: 0, z: 8, r: 7 }

type Wave = { kx: number; kz: number; phase: number; amp: number }
type Bump = { x: number; z: number; r: number; h: number }
let built: { seed: number; waves: Wave[]; bumps: Bump[] } | null = null

/** Small seeded generator, the same one the run uses */
function rand(seed: number) {
  let a = seed >>> 0
  return () => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = Math.imul(a ^ (a >>> 15), 1 | a)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

function build(seed: number) {
  const r = rand(seed ^ 0x5bd1e995)
  const waves = Array.from({ length: 5 }, (_, i) => {
    const a = r() * Math.PI * 2
    const k = 0.05 + i * 0.035 + r() * 0.03
    return { kx: Math.cos(a) * k, kz: Math.sin(a) * k, phase: r() * Math.PI * 2, amp: 0.55 / (1 + i * 0.6) }
  })
  // A few big hills and a crater or two, kept inside the play circle
  const bumps = Array.from({ length: 6 }, (_, i) => {
    const a = r() * Math.PI * 2
    const d = 12 + r() * 22
    return { x: Math.cos(a) * d, z: Math.sin(a) * d, r: 5 + r() * 6, h: i < 4 ? 1.2 + r() * 1.6 : -(0.8 + r()) }
  })
  return { seed, waves, bumps }
}

const smooth = (t: number) => (t <= 0 ? 0 : t >= 1 ? 1 : t * t * (3 - 2 * t))

/** Ground height at (x, z), metres; 0 is the old flat floor */
export function heightAt(x: number, z: number): number {
  if (!built || built.seed !== terrain.seed) built = build(terrain.seed)
  let h = 0
  for (const w of built.waves) h += Math.sin(x * w.kx + z * w.kz + w.phase) * w.amp
  for (const b of built.bumps) {
    const d2 = ((x - b.x) ** 2 + (z - b.z) ** 2) / (b.r * b.r)
    h += b.h * Math.exp(-d2 * 2)
  }
  h = Math.max(-1.2, Math.min(HILL, h))
  // Flatten toward the start, the pads and the rim
  let keep = smooth((Math.hypot(x - START.x, z - START.z) - START.r) / 5)
  for (const p of ARENA.pads) keep = Math.min(keep, smooth((Math.hypot(x - p.x, z - p.z) - p.r - 0.5) / 2.5))
  keep = Math.min(keep, smooth((ARENA.radius - 1 - Math.hypot(x, z)) / 6))
  return h * keep
}

/** A new ground for the next run */
export function rerollTerrain(seed: number) {
  terrain.seed = seed
}

import { seededRandom } from '../random'
import { BARE, HEATH_GRID, HEATH_SIZE, THIN, WIND, heath } from './heath'
import { FX, FZ, GATE, PEN } from './places/farmLayout'
import { atFoss } from './places/fossLayout'
import { atGeyser } from './places/geyserLayout'
import { layoutWood } from './places/woodLayout'
import { SEA_LEVEL, groundAt, noise2, shoreAt, slopeAt, smoothstep } from './terrain'

/**
 * Where frozen grass stands: in the heath the wind keeps bare (heath.ts) and through the thin snow round it, in a
 * band of lyme grass above the shingle, in the lee of every rock, and along the fold's fence, where no sheep gets
 * at it. Worked out once for the whole land; which of it is drawn is the ring's business (groundCoverRing.ts).
 */

/** A tuft of grass, or a clump of last summer's tall stalks */
export type Kind = 'tuft' | 'stalks'
export type Spot = { x: number; z: number; kind: Kind; size: number }

type Dice = () => number
const between = (dice: Dice, lo: number, hi: number) => lo + (hi - lo) * dice()

/** In the heath: thick in its heart, a tip here and there where the snow is only thin */
function onHeath(dice: Dice, out: Spot[]) {
  const { bare, at } = heath()
  const cell = HEATH_SIZE / HEATH_GRID
  for (let k = 0; k < bare.length; k++) {
    if (bare[k] < THIN - 0.08) continue
    const [x0, z0] = [((k % HEATH_GRID) / HEATH_GRID - 0.5) * HEATH_SIZE, (Math.floor(k / HEATH_GRID) / HEATH_GRID - 0.5) * HEATH_SIZE]
    for (let n = 0; n < 2; n++) {
      const [x, z, roll] = [x0 + dice() * cell, z0 + dice() * cell, dice()]
      const here = at(x, z)
      if (roll > smoothstep(THIN - 0.05, BARE + 0.12, here) * 0.62) continue
      out.push({ x, z, kind: dice() < 0.09 ? 'stalks' : 'tuft', size: between(dice, 0.7, 1.15) + 0.4 * smoothstep(THIN, BARE + 0.1, here) * dice() })
    }
  }
}

/** Above the shingle the lyme grass stands in banks, taller than anything inland */
function onShore(dice: Dice, out: Spot[]) {
  for (let x = -124; x < 124; x += 0.45) {
    for (let up = 1; up < 11; up += 0.55) {
      const [px, pz] = [x + dice() * 0.45, shoreAt(x) + up + dice() * 0.55]
      const [high, roll, sort] = [groundAt(px, pz) - SEA_LEVEL, dice(), dice()]
      const bank = smoothstep(0.46, 0.62, noise2(px * 0.085 + 50, pz * 0.085)) * smoothstep(0.72, 0.9, high) * smoothstep(1.9, 1.3, high)
      if (roll < bank * 0.75) out.push({ x: px, z: pz, kind: sort < 0.14 ? 'stalks' : 'tuft', size: between(dice, 1.15, 1.9) })
    }
  }
}

/** Grass keeps its head up in the lee of a rock, where the wind cannot flatten it nor the snow bury it */
function byRocks(dice: Dice, out: Spot[]) {
  const lee = Math.atan2(WIND[1], WIND[0])
  for (const rock of layoutWood().rocks) {
    const count = 2 + Math.floor(rock.r * 4 * dice())
    for (let n = 0; n < count; n++) {
      const [a, off] = [lee + (dice() - 0.5) * 4.2, rock.r * between(dice, 0.72, 1.0) + 0.1]
      const [x, z] = [rock.x + Math.cos(a) * off, rock.z + Math.sin(a) * off]
      if (groundAt(x, z) > SEA_LEVEL + 0.5) out.push({ x, z, kind: dice() < 0.12 ? 'stalks' : 'tuft', size: between(dice, 0.8, 1.35) })
    }
  }
}

/** Along the fence of the fold, either side of the rails, but not in the gateway */
function byFence(dice: Dice, out: Spot[]) {
  const { x0, x1, z0, z1 } = PEN
  const add = (lx: number, lz: number) => {
    if (dice() > 0.55 || (Math.abs(lx - x0) < 0.6 && lz > GATE.z0 - 0.3 && lz < GATE.z1 + 0.3)) return
    out.push({ x: FX + lx + (dice() - 0.5) * 0.5, z: FZ + lz + (dice() - 0.5) * 0.5, kind: dice() < 0.1 ? 'stalks' : 'tuft', size: between(dice, 0.75, 1.25) })
  }
  for (let x = x0; x <= x1; x += 0.5) [z0, z1].forEach((z) => add(x, z))
  for (let z = z0; z <= z1; z += 0.5) [x0, x1].forEach((x) => add(x, z))
}

/** The slope past which the land is bare rock (landShader.ts) */
const STEEP = 0.62

let known: Spot[] | null = null

/** Every spot on the land where something stands. Always the same. */
export function coverSpots(): Spot[] {
  if (known) return known
  const dice = seededRandom(4711)
  known = []
  onHeath(dice, known)
  onShore(dice, known)
  byRocks(dice, known)
  byFence(dice, known)
  // Nothing roots on rock, which is what shows wherever the land is this steep
  known = known.filter((spot) => Math.hypot(...slopeAt(spot.x, spot.z)) < STEEP)
  // Nor in the waterfall's rock and water, nor on the geyser's scalded ground
  known = known.filter((spot) => !atFoss(spot.x, spot.z) && !atGeyser(spot.x, spot.z))
  return known
}

/** Squares of land this wide are looked through together when the ring is dealt */
export const PATCH = 12
const ACROSS = Math.ceil(HEATH_SIZE / PATCH)
const squareOf = (x: number, z: number) => Math.min(ACROSS - 1, Math.max(0, Math.floor((z + HEATH_SIZE / 2) / PATCH))) * ACROSS + Math.min(ACROSS - 1, Math.max(0, Math.floor((x + HEATH_SIZE / 2) / PATCH)))

/**
 * The spots of one kind, sorted by the square of land they stand in: where (x, z), the sixteen numbers each is
 * placed by, the lot each has drawn (those with a low one are the last to be left out when there must be fewer),
 * and where each square's spots begin.
 */
export type Patches = { count: number; at: Float32Array; matrices: Float32Array; lot: Float32Array; starts: Int32Array; across: number }

/** How a thing of `size` stands at a spot: turned anyhow, leaning a little with the land */
function stand(spot: Spot, dice: Dice, into: Float32Array, k: number) {
  const [yaw, wide, tall] = [dice() * Math.PI * 2, spot.size * between(dice, 0.85, 1.2), spot.size * between(dice, 0.8, 1.25)]
  const [sx, sz] = slopeAt(spot.x, spot.z)
  const [c, s] = [Math.cos(yaw), Math.sin(yaw)]
  // Columns: the thing's own x, its upright (tipped half way to the land's own), its z; then where it stands
  const up = [-sx * 0.5, 1, -sz * 0.5]
  const m = [c * wide, 0, -s * wide, 0, up[0] * tall, up[1] * tall, up[2] * tall, 0, s * wide, 0, c * wide, 0, spot.x, groundAt(spot.x, spot.z) - 0.02, spot.z, 1]
  into.set(m, k * 16)
}

export function patchesOf(spots: Spot[], kind: Kind, seed = 7): Patches {
  const dice = seededRandom(seed)
  const mine = spots.filter((s) => s.kind === kind).map((spot) => ({ spot, square: squareOf(spot.x, spot.z) }))
  mine.sort((a, b) => a.square - b.square)
  const patches: Patches = { count: mine.length, at: new Float32Array(mine.length * 2), matrices: new Float32Array(mine.length * 16), lot: new Float32Array(mine.length), starts: new Int32Array(ACROSS * ACROSS + 1), across: ACROSS }
  mine.forEach(({ spot, square }, k) => {
    patches.at.set([spot.x, spot.z], k * 2)
    patches.lot[k] = dice()
    stand(spot, dice, patches.matrices, k)
    patches.starts[square + 1]++
  })
  for (let q = 0; q < ACROSS * ACROSS; q++) patches.starts[q + 1] += patches.starts[q]
  return patches
}

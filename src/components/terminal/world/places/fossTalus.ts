import * as THREE from 'three'
import type { Part } from '../../room/geometry'
import { seededRandom } from '../../random'
import { SEA_LEVEL, groundAt, noise2 } from '../terrain'
import { made } from './farmSurface'
import { BASALT, overLedge, soften } from './fossColumns'
import { LEDGE, LIP, OUTFLOW, POOL, SILL, cliffAt, faceLine, inHollow, inward } from './fossLayout'
import { boulder, put } from './lighthouseGeometry'
import { drum } from './puffinsColumns'
import { rock } from './stoneSurface'

/**
 * What lies loose about the waterfall: lengths of column that have come away and lie in heaps at the foot of the
 * walls and under the ledge, the bar of boulders that holds the pool in, the shingle the outflow runs over (broken
 * basalt, rolled a little), and the hummocks that spray has frozen into and snow has covered.
 */

const SCREE = ['#5d6068', '#53565d', '#66686c']
const [GRAVEL, SNOW] = ['#33363b', '#dfe9f5']
const inPool = (x: number, z: number, berth = 0.3) => Math.hypot(x - POOL.x, z - POOL.z) < POOL.r + berth

/** One fallen length: lying on its side as often as not, half sunk in the snow */
function fallen(x: number, z: number, n: number, random: () => number, big = 1): Part {
  const lying = random() < 0.7
  const wide = (0.15 + random() * 0.11) * big
  const long = (0.35 + random() * 1.1) * big
  const turn: [number, number, number] = [lying ? Math.PI / 2 + (random() - 0.5) * 0.5 : (random() - 0.5) * 0.5, random() * 6.3, (random() - 0.5) * 0.4]
  return put(soften(drum(long, wide, n)), BASALT[n % BASALT.length], [x, groundAt(x, z) + (lying ? wide * 0.55 : long * 0.2), z], turn)
}

/** Heaps at the foot of the walls, a pile where each spur runs out, and the fall of stone under the ledge's steps */
export function fallenParts(shapes: THREE.BufferGeometry[]): Part[] {
  const random = seededRandom(61)
  const out: Part[] = []
  const line = faceLine(44)
  line.forEach((spot, n) => {
    const [ix, iz] = inward(line, n)
    for (let k = 0; k < 3; k++) {
      const far = 0.35 + random() * random() * 2.6
      const [x, z] = [spot[0] - ix * far + (random() - 0.5) * 0.8, spot[1] - iz * far + (random() - 0.5) * 0.8]
      if (cliffAt(spot) < 0.9 || inPool(x, z) || overLedge(x, z, 1.3) || !inHollow(x, z)) continue
      if (k === 2 && n % 9 === 0) {
        const size = 0.28 + random() * 0.4
        out.push(put(rock(shapes, n * 3 + 1, [size * 1.1, size * 0.7, size * 0.9]), SCREE[n % SCREE.length], [x, groundAt(x, z) + size * 0.2, z], [0, random() * 6, 0]))
      } else out.push(fallen(x, z, n * 3 + k, random, far < 1 ? 1.25 : 1))
    }
  })
  // Under the ledge, down to the water's edge
  for (let k = 0; k < 26; k++) {
    const [x, z] = [LEDGE.x + (random() - 0.5) * 8.6, LEDGE.from - 1.2 - random() * random() * 1.7]
    if (!inPool(x, z, 0.1)) out.push(fallen(x, z, 400 + k, random, 1.15))
  }
  return out
}

/** The bar across the seaward side of the hollow: boulders the fall has rolled there, low enough to see the pool over */
export function sillParts(shapes: THREE.BufferGeometry[]): Part[] {
  const random = seededRandom(71)
  return SILL.flatMap(([x, z], n) =>
    [0, 1, 2].map((k) => {
      const size = k ? 0.14 + random() * 0.16 : 0.3 + random() * 0.2
      const [sx, sz] = [x + k * (random() - 0.5) * 1.1, z + k * (random() - 0.5) * 1.1]
      const lie: [number, number, number] = [sx, Math.max(groundAt(sx, sz), POOL.y - 0.25) + size * 0.2, sz]
      if (k || n % 2) return put(soften(drum(size * 2, size, n * 3 + k)), BASALT[(n + k) % BASALT.length], lie, [random() * 3, random() * 6, 0])
      return put(rock(shapes, n * 5, [size * 1.3, size * 0.7, size]), SCREE[n % SCREE.length], lie, [0, random() * 6, 0])
    })
  )
}

/** How near a spot is to any strand of the outflow, metres */
export function fromOutflow(x: number, z: number): number {
  let near = Infinity
  for (const strand of OUTFLOW) {
    for (let n = 0; n + 1 < strand.length; n++) {
      const [[ax, az], [bx, bz]] = [strand[n], strand[n + 1]]
      const t = Math.min(1, Math.max(0, ((x - ax) * (bx - ax) + (z - az) * (bz - az)) / ((bx - ax) ** 2 + (bz - az) ** 2)))
      near = Math.min(near, Math.hypot(x - ax - (bx - ax) * t, z - az - (bz - az) * t))
    }
  }
  return near
}

/** The bed of the outflow: a sheet of wet gravel a finger over the beach, going under the snow at its edges */
function bedShape(): THREE.BufferGeometry {
  const [x0, z0, step, across, deep] = [-90.4, -43.6, 0.55, 15, 12]
  const at: number[] = []
  for (let j = 0; j <= deep; j++) {
    for (let i = 0; i <= across; i++) {
      const [x, z] = [x0 + i * step, z0 + j * step]
      const far = fromOutflow(x, z)
      at.push(x, Math.max(groundAt(x, z), SEA_LEVEL - 0.1) + 0.035 - 0.12 * Math.max(0, far - 0.9), z)
    }
  }
  const index: number[] = []
  for (let j = 0; j < deep; j++) {
    for (let i = 0; i < across; i++) {
      const a = j * (across + 1) + i
      if (fromOutflow(x0 + (i + 0.5) * step, z0 + (j + 0.5) * step) < 1.5) index.push(a, a + across + 1, a + 1, a + 1, a + across + 1, a + across + 2)
    }
  }
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(at, 3))
  g.setIndex(index)
  g.computeVertexNormals()
  return g
}

/** The shingle: the gravel bed, and broken basalt lying on and beside it, thickest on the bars between the strands */
export function shingleParts(): Part[] {
  const random = seededRandom(93)
  const out: Part[] = made('plain', [{ shape: bedShape(), color: GRAVEL }])
  for (let k = 0; k < 150 && out.length < 56; k++) {
    const [x, z] = [-90 + random() * 7.6, -43.2 + random() * 6]
    const far = fromOutflow(x, z)
    if (far > 1.5 || far < 0.2 + 0.3 * random() || groundAt(x, z) < SEA_LEVEL - 0.05) continue
    const size = 0.05 + random() * random() * 0.16
    out.push(put(soften(drum(size * (1 + random()), size, k)), BASALT[k % BASALT.length], [x, groundAt(x, z) + size * 0.5, z], [random() * 3, random() * 6, random() * 3]))
  }
  return out
}

/** The mound of rime beside the plunge, downwind of it: where, how far it reaches and how high it stands over the pool */
export const MOUND = { x: POOL.x + 2.4, z: POOL.z + 0.9, r: 1.1, tall: 1.45 } as const

/**
 * Spray frozen where it fell and snowed over: a mound of it beside the plunge, a heap of lumps with the biggest
 * in the middle, a smaller one upwind, and low hummocks either side and along the sill.
 */
export function hummockParts(): Part[] {
  const random = seededRandom(83)
  const lump = (x: number, z: number, size: number, n: number, tall = 0.42): Part => ({ shape: boulder(size, n * 7 + 2, [1.25, tall, 1.1], size > 1 ? 2 : 1), color: SNOW, at: [x, Math.max(groundAt(x, z), POOL.y) + size * tall * 0.3, z], turn: [0, random() * 6, 0] })
  const out: Part[] = [lump(MOUND.x, MOUND.z, MOUND.r, 90, MOUND.tall / MOUND.r), lump(POOL.x - 2.4, POOL.z + 1.2, 0.62, 91, 0.9)]
  for (let k = 1; k < 7; k++) {
    const a = k * 1.05 + random()
    out.push(lump(MOUND.x + Math.cos(a) * MOUND.r * 0.9, MOUND.z + Math.sin(a) * MOUND.r * 0.9, 0.3 + random() * 0.3, 92 + k, 0.6 + random() * 0.5))
  }
  for (const side of [-1, 1]) {
    for (let k = 0; k < 3; k++) out.push(lump(LIP.x + side * (3.4 + k * 0.6 + random() * 0.3), LIP.z - 1.0 - k * 0.6 + random() * 0.4, 0.4 + random() * 0.3, k + side * 10))
  }
  SILL.forEach(([x, z], n) => n !== 2 && n !== 3 && out.push(lump(x + (noise2(n, 3) - 0.5), z + 0.3, 0.3 + noise2(n, 9) * 0.25, n + 40)))
  return made('plain', out)
}

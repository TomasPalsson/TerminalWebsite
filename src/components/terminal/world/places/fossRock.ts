import * as THREE from 'three'
import type { Part } from '../../room/geometry'
import { seededRandom } from '../../random'
import { groundAt, noise2, smoothstep } from '../terrain'
import { made } from './farmSurface'
import { BROKEN, CAP, HEART, LIP, POOL, SILL, TOP, benchAt, cliffAt, edgeLine, faceLine, inward, roofOutline } from './fossLayout'
import { boulder, put } from './lighthouseGeometry'
import { ROOT, column, drum } from './puffinsColumns'
import { COLUMN, STEP } from './puffinsLayout'
import { mergeKinds, rock } from './stoneSurface'

/**
 * The rock of the waterfall as one geometry, in the world's own metres: the cliff of basalt columns (the puffin
 * cliff's, puffinsColumns.ts), the cap rock that lies on them with the bench's snow on top, the roof of the recess
 * behind the fall, and the broken lengths and boulders at the foot and round the pool. `weather` lays snow on what
 * faces up and wets what the spray reaches.
 */

type Spot = [number, number]
const BASALT = ['#6c7079', '#787c84', '#5e626b', '#7e7e80', '#666a71', '#595d66']
const [CAPROCK, DARK, SNOW] = ['#55585f', '#2c2e33', '#dfe9f5']
const SCREE = ['#7c8089', '#6e727a', '#86888c']
/** Columns stand this far apart along the cliff's foot: a little less than their width, so no gap shows */
const APART = 0.8

/** One column on the snow at (x, z), its top `under` the bench's; in drums if `fine`, else one plain length */
function standing(n: number, row: number, x: number, z: number, top: number, fine: boolean): Part | null {
  const foot = groundAt(x, z)
  const tall = top - foot
  if (tall < 0.45) return null
  return put(column({ i: n, j: row, x, z, top: tall }, fine ? -ROOT : tall), BASALT[Math.abs(n * 7 + row * 3) % BASALT.length], [x, foot, z])
}

/**
 * The cliff: a row of columns along its foot up into the cap rock, a plain row behind them to close the gaps, and
 * before them here and there one that has lost its upper lengths and stands as a stub with snow on its head.
 */
function columnParts(fine: boolean): Part[] {
  const line = faceLine(APART)
  const random = seededRandom(51)
  const out: (Part | null)[] = []
  line.forEach(([x, z], n) => {
    const [ix, iz] = inward(line, n)
    // Under the cap rock they all end in it; where the bench has broken down each stands a step or two off the next
    const under = x < BROKEN + 0.4 ? TOP - CAP + 0.14 : Math.round((benchAt(x) - 0.2) / STEP + (noise2(n * 3.7, 2) - 0.5) * 2.4) * STEP
    out.push(standing(n, 0, x, z, under, fine))
    out.push(standing(n, 1, x + ix * 0.74 + iz * 0.4, z + iz * 0.74 - ix * 0.4, under + (x < BROKEN + 0.4 ? 0 : STEP), false))
    const stub = random()
    const tall = cliffAt([x, z])
    if (fine && stub < 0.3 && tall > 1.6) out.push(standing(n, 2, x - ix * 0.76 + iz * 0.37, z - iz * 0.76 - ix * 0.37, groundAt(x, z) + tall * (0.1 + random() * 0.5), true))
  })
  return out.filter((part): part is Part => part !== null)
}

/** How much of its cap rock the bench still has at x: none where it has broken down */
const capped = (x: number) => smoothstep(BROKEN + 0.8, BROKEN - 0.6, x)

/** A band that runs along a line: each `row` is [how far out from the line, how far below the bench's top], joined to the next */
function band(line: Spot[], rows: [number, number][], seed: number, thin = false): THREE.BufferGeometry {
  const at: number[] = []
  line.forEach((spot, n) => {
    const [ix, iz] = inward(line, n)
    rows.forEach(([out, y], r) => {
      // The rock is rough and no two metres of it stand alike; its top and bottom edges are left true
      const rough = r > 0 && r < rows.length - 1 ? (noise2(n * 0.7 + seed, r * 3.1) - 0.5) * 0.22 : 0
      at.push(spot[0] - ix * (out + rough), benchAt(spot[0]) - (y - rough * 0.3) * (thin ? capped(spot[0]) : 1), spot[1] - iz * (out + rough))
    })
  })
  const index: number[] = []
  for (let n = 0; n + 1 < line.length; n++) {
    for (let r = 0; r + 1 < rows.length; r++) {
      const a = n * rows.length + r
      index.push(a, a + rows.length, a + 1, a + 1, a + rows.length, a + rows.length + 1)
    }
  }
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(at, 3))
  g.setIndex(index)
  g.computeVertexNormals()
  return g
}

/** A flat sheet with this outline, `y` up, facing up or down */
function sheet(outline: Spot[], y: number, up: boolean): THREE.BufferGeometry {
  const shape = new THREE.Shape(outline.map(([x, z]) => new THREE.Vector2(x, up ? -z : z)))
  return new THREE.ShapeGeometry(shape).rotateX(up ? -Math.PI / 2 : Math.PI / 2).translate(0, y, 0)
}

/** The snow on the bench: laid out from the heart of the hill to every spot of the edge, drifted deeper towards the hill */
function snowShape(edge: Spot[]): THREE.BufferGeometry {
  const shares = [0, 0.07, 0.18, 0.36, 0.62, 1]
  const at: number[] = []
  for (const [ex, ez] of edge) {
    for (const k of shares) {
      const [x, z] = [ex + (HEART[0] - ex) * k, ez + (HEART[1] - ez) * k]
      const drift = k ? 0.3 * noise2(x * 0.5 + 2, z * 0.5) + 0.22 * noise2(x * 1.7, z * 1.7 + 6) + 0.9 * k : 0
      at.push(x, benchAt(x) + drift, z)
    }
  }
  const index: number[] = []
  for (let n = 0; n + 1 < edge.length; n++) {
    for (let r = 0; r + 1 < shares.length; r++) {
      const a = n * shares.length + r
      index.push(a, a + 1, a + shares.length, a + 1, a + shares.length + 1, a + shares.length)
    }
  }
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(at, 3))
  g.setIndex(index)
  g.computeVertexNormals()
  return g
}

/** The cap rock: the bench's snow, a roll of it hanging over the edge, the rough face of the rock under that, and the roof of the recess */
function capParts(): Part[] {
  const edge = edgeLine(0.7)
  return made('plain', [
    { shape: snowShape(edge), color: SNOW },
    { shape: band(edge, [[0, 0], [0.16, 0.05], [0.2, 0.2], [0.08, 0.3]], 3), color: SNOW },
    { shape: band(edge, [[0.08, 0.3], [0.14, 0.55], [0.02, 0.85], [-0.06, CAP]], 9, true), color: CAPROCK },
    { shape: sheet(roofOutline(0.7), TOP - CAP, false), color: DARK },
  ])
}

/** Lengths of column that have come away and lie at the cliff's foot, and scanned boulders among them */
function fallenParts(shapes: THREE.BufferGeometry[]): Part[] {
  const random = seededRandom(61)
  const out: Part[] = []
  const line = faceLine(1.7)
  line.forEach((spot, n) => {
    const [ix, iz] = inward(line, n)
    const far = 1.2 + random() * 2.2
    const [x, z] = [spot[0] - ix * far + (random() - 0.5), spot[1] - iz * far + (random() - 0.5)]
    const lying = random() < 0.65
    const wide = COLUMN * (0.55 + random() * 0.4)
    const size = 0.3 + random() * 0.55
    // None in the water, and none where the cliff has all but run out
    if (cliffAt(spot) < 1.5 || Math.hypot(x - POOL.x, z - POOL.z) < POOL.r + 0.3) return
    if (n % 2) out.push(put(drum(0.4 + random() * 0.8, wide, n), BASALT[n % BASALT.length], [x, groundAt(x, z) + (lying ? wide * 0.4 : 0.12), z], [lying ? Math.PI / 2 + (random() - 0.5) * 0.4 : (random() - 0.5) * 0.3, random() * 6, (random() - 0.5) * 0.3]))
    else out.push(put(rock(shapes, n * 3 + 1, [size * 1.1, size * 0.7, size * 0.9]), SCREE[n % SCREE.length], [x, groundAt(x, z) + size * 0.15, z], [0, random() * 6, 0]))
  })
  return out
}

/** The bar across the seaward side of the hollow: boulders the fall has rolled there, holding the pool in */
function sillParts(shapes: THREE.BufferGeometry[]): Part[] {
  const random = seededRandom(71)
  return SILL.flatMap(([x, z], n) =>
    [0, 1].map((k) => {
      const size = k ? 0.3 + random() * 0.2 : 0.5 + random() * 0.25
      const [sx, sz] = [x + k * (random() - 0.5) * 1.3, z + k * (random() - 0.5) * 1.3]
      return put(rock(shapes, n * 5 + k, [size * 1.2, size * 0.75, size], !k), SCREE[(n + k) % SCREE.length], [sx, Math.max(groundAt(sx, sz), POOL.y - 0.25) + size * 0.2, sz], [0, random() * 6, 0])
    })
  )
}

/** Spray frozen where it fell and snowed over: low hummocks either side of the plunge and along the sill */
function hummockParts(): Part[] {
  const random = seededRandom(83)
  const lump = (x: number, z: number, size: number, n: number): Part => ({ shape: boulder(size, n * 7 + 2, [1.25, 0.4, 1.1], 2), color: SNOW, at: [x, Math.max(groundAt(x, z), POOL.y) + size * 0.1, z], turn: [0, random() * 6, 0] })
  const out: Part[] = []
  for (const side of [-1, 1]) {
    for (let k = 0; k < 4; k++) out.push(lump(LIP.x + side * (2.3 + k * 0.5 + random() * 0.3), LIP.z - 0.7 - k * 0.7 + random() * 0.4, 0.45 + random() * 0.4, k + side * 10))
  }
  SILL.forEach(([x, z], n) => out.push(lump(x + (noise2(n, 3) - 0.5), z + 0.25, 0.35 + noise2(n, 9) * 0.3, n + 40)))
  return made('plain', out)
}

/** Snow on what faces up and is out of the spray; round the fall the stone is wet and bare */
export function weather(g: THREE.BufferGeometry): THREE.BufferGeometry {
  const { position: p, normal: n, aCoat: coat } = g.attributes
  for (let i = 0; i < p.count; i++) {
    const [x, y, z] = [p.getX(i), p.getY(i), p.getZ(i)]
    const off = Math.hypot(x - LIP.x, Math.max(0, Math.abs(z - (LIP.z - 0.8)) - 2.2))
    const wet = y < TOP - 0.2 ? smoothstep(5.2, 2.2, off + (noise2(x * 1.1, z * 1.1 + y) - 0.5) * 1.5) : 0
    coat.setXYZ(i, 0, smoothstep(0.5, 0.85, n.getY(i)) * (1 - wet), wet)
  }
  return g
}

/** The whole of the rock. `shapes` are the scanned rocks (woodStones' `unitShapes`); `fine` is the cliff as seen from near, jointed and with its fallen stone. */
export function fossGeometry(shapes: THREE.BufferGeometry[], fine: boolean): THREE.BufferGeometry {
  const g = weather(mergeKinds([...columnParts(fine), ...capParts(), ...sillParts(shapes), ...hummockParts(), ...(fine ? fallenParts(shapes) : [])]))
  g.computeBoundingSphere()
  return g
}

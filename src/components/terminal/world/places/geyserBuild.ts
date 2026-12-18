import * as THREE from 'three'
import { rod, tube, type Part } from '../../room/geometry'
import { seededRandom } from '../../random'
import { noise2, smoothstep } from '../terrain'
import { made } from './farmSurface'
import { MOUND, POOL, RING, landAt, postAt, reachAt, sinterAt } from './geyserLayout'
import { put } from './lighthouseGeometry'
import { mergeKinds, rock } from './stoneSurface'

/**
 * All of the geyser that stands still, as one geometry in its own frame: the sinter mound with its bowl, the ring of
 * posts and rope, and a few stones the frost has lifted at the apron's edge. `dress` then paints the sinter (pale
 * where the water stands, rust where it runs off) and says where it is wet and where the snow has been able to lie.
 */

/** Metres from the middle at which the bowl is cut into rings: close together where it turns over the lip */
const BOWL_RINGS = [0, POOL.throat * 0.85, POOL.throat, 0.5, 0.72, 0.95, 1.15, POOL.r, POOL.r + 0.12, POOL.r + 0.3]
const APRON_RINGS = 12
const SIDES = 64
const [WOOD, HEMP, SNOW] = ['#58442f', '#9a8458', '#dfe9f5']
const STONES = ['#6e7279', '#7c8089', '#666a71']

/** The mound as a web of rings round the vent, each ring reaching as far as the sinter does on that side */
export function moundShape(): THREE.BufferGeometry {
  const at: number[] = []
  const rings = BOWL_RINGS.length + APRON_RINGS
  for (let ring = 0; ring < rings; ring++) {
    for (let side = 0; side <= SIDES; side++) {
      const a = (side / SIDES) * Math.PI * 2
      const inner = BOWL_RINGS[BOWL_RINGS.length - 1]
      const k = (ring - BOWL_RINGS.length + 1) / APRON_RINGS
      const r = ring < BOWL_RINGS.length ? BOWL_RINGS[ring] : inner + (reachAt(a) + 0.3 - inner) * k ** 1.25
      const [x, z] = [Math.cos(a) * r, Math.sin(a) * r]
      at.push(x, sinterAt(x, z) + landAt(x, z), z)
    }
  }
  const index: number[] = []
  for (let ring = 0; ring + 1 < rings; ring++) {
    for (let side = 0; side < SIDES; side++) {
      const a = ring * (SIDES + 1) + side
      index.push(a, a + 1, a + SIDES + 1, a + 1, a + SIDES + 2, a + SIDES + 1)
    }
  }
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(at, 3))
  g.setIndex(index)
  g.computeVertexNormals()
  return g
}

/** The ring: posts with a cap of snow, and a rope slung from one to the next */
function ringParts(): Part[] {
  const parts: Part[] = []
  for (let i = 0; i < RING.posts; i++) {
    const [a, b] = [postAt(i), postAt((i + 1) % RING.posts)]
    const [ya, yb] = [landAt(a.x, a.z), landAt(b.x, b.z)]
    const lean: [number, number, number] = [(noise2(i * 5.3, 1) - 0.5) * 0.14, i * 1.7, (noise2(i * 4.1, 9) - 0.5) * 0.14]
    parts.push(put(rod(0.055, RING.tall + 0.3, 7, 0.045), WOOD, [a.x, ya + RING.tall / 2 - 0.15, a.z], lean))
    parts.push(...made('plain', [put(rod(0.062, 0.05, 7, 0.03), SNOW, [a.x, ya + RING.tall + 0.02, a.z])]))
    const hung = Array.from({ length: 7 }, (_, n): [number, number, number] => {
      const k = n / 6
      return [a.x + (b.x - a.x) * k, ya + (yb - ya) * k + RING.tall - 0.1 - RING.sag * 4 * k * (1 - k), a.z + (b.z - a.z) * k]
    })
    parts.push({ shape: tube(hung, 0.014, 5, 6), color: HEMP })
  }
  return parts
}

/** Stones at the edge of the apron, where the sinter gives way to frozen ground */
function stoneParts(shapes: THREE.BufferGeometry[]): Part[] {
  const random = seededRandom(77)
  return Array.from({ length: 9 }, (_, k) => {
    const a = (k / 9) * Math.PI * 2 + random() * 0.5
    const r = reachAt(a) * (0.78 + random() * 0.3)
    const size = 0.14 + random() * 0.26
    const [x, z] = [Math.cos(a) * r, Math.sin(a) * r]
    return put(rock(shapes, k * 5 + 2, [size * 1.2, size * 0.7, size]), STONES[k % STONES.length], [x, Math.max(sinterAt(x, z), 0) + landAt(x, z) + size * 0.2, z], [0, random() * 6, 0])
  })
}

const [PALE, BUFF, RUST, GRIT, DEEP] = ['#aab2b0', '#b0aa9c', '#8c6f50', '#6a6965', '#0c2d38'].map((c) => new THREE.Color(c))
const TINT = new THREE.Color()

/** What the sinter looks like `r` from the vent towards `a`: [how wet 0..1, how much snow may lie 0..1], colour left in TINT */
function sinterLook(x: number, z: number): [number, number] {
  const r = Math.hypot(x, z)
  const a = Math.atan2(z, x)
  const out = smoothstep(POOL.r, reachAt(a), r)
  // Three ways the overflow has taken down the apron, stained with iron
  const runs = smoothstep(0.62, 0.9, noise2(Math.cos(a) * 2.2 + 3, Math.sin(a) * 2.2 + 8)) * (1 - out)
  const streak = noise2(a * 9, r * 0.6) * 0.5 + noise2(x * 2.6, z * 2.6) * 0.5
  TINT.copy(BUFF).lerp(RUST, smoothstep(0.4, 0.8, streak) * 0.4 + runs * 0.35).lerp(GRIT, smoothstep(0.5, 1, out) * 0.8)
  // In the bowl the silica is clean and pale, and the pipe is a blue dark
  if (r < POOL.r + 0.3) TINT.lerp(PALE, smoothstep(POOL.r + 0.3, POOL.r - 0.1, r)).lerp(DEEP, smoothstep(POOL.throat + 0.35, POOL.throat, r))
  const wet = Math.max(smoothstep(2.7, 1.5, r) * 0.85, runs * 0.9)
  const snow = smoothstep(0.26, 0.6, out + (noise2(x * 0.8 + 5, z * 0.8) - 0.5) * 0.3) * (1 - runs)
  return [wet, snow]
}

/** Paints the mound (the first `corners` of the merged geometry) and lays snow on whatever else faces up */
function dress(g: THREE.BufferGeometry, corners: number): THREE.BufferGeometry {
  const { position: p, normal: n, color: c, aCoat: coat } = g.attributes
  for (let i = 0; i < p.count; i++) {
    if (i >= corners) {
      coat.setY(i, smoothstep(0.5, 0.85, n.getY(i)) * 0.9)
      continue
    }
    const [wet, snow] = sinterLook(p.getX(i), p.getZ(i))
    c.setXYZ(i, TINT.r, TINT.g, TINT.b)
    coat.setXYZ(i, 0, snow, wet)
  }
  return g
}

/** Everything that stands still. `shapes` are the scanned rocks (woodStones' `unitShapes`). */
export function geyserGeometry(shapes: THREE.BufferGeometry[]): THREE.BufferGeometry {
  const mound = moundShape()
  const corners = (mound.index as THREE.BufferAttribute).count
  const g = dress(mergeKinds([...made('plain', [{ shape: mound, color: '#b0aa9c' }]), ...ringParts(), ...stoneParts(shapes)]), corners)
  g.computeBoundingSphere()
  return g
}

/** How far out and how high the still part reaches, for whoever asks whether its shadow can be seen */
export const REACH = { out: RING.r + 0.5, tall: Math.max(RING.tall, MOUND.rim) } as const

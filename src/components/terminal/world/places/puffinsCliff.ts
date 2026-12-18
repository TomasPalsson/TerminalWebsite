import * as THREE from 'three'
import type { Part } from '../../room/geometry'
import { seededRandom } from '../../random'
import { SEA_LEVEL, noise2 } from '../terrain'
import { made } from './farmSurface'
import { put } from './lighthouseGeometry'
import { column, drum } from './puffinsColumns'
import { BLUFF, BURROW, COLUMN, INNER, STACK, columns, cragAt, footAt, ledges, type Ledge } from './puffinsLayout'
import { mergeKinds, rock } from './stoneSurface'

/**
 * The puffins' cliff as one geometry, in the world's own metres: the basalt columns (puffinsColumns.ts), the shelves
 * of turf the burrows are dug into with their dark mouths and last year's grass, and broken lengths of column and
 * scanned rocks fallen round the foot. `weather` lays snow on what faces up and wets what the sea reaches.
 */

const BASALT = ['#6c7079', '#787c84', '#5e626b', '#7e7e80', '#666a71', '#595d66']
const SCREE = ['#7c8089', '#6e727a', '#86888c']
/** A bank of old turf: its earth, the dead sward on top, the dark of a hole in it, and last year's grass */
const [EARTH, TURF, DARK] = ['#6a5740', '#6a6034', '#070605']
const STRAW = ['#b9ae72', '#a0955c', '#c8be84']
const smoothstep = (a: number, b: number, v: number) => {
  const t = Math.min(1, Math.max(0, (v - a) / (b - a)))
  return t * t * (3 - 2 * t)
}

function columnParts(): Part[] {
  return columns().map((c) => put(column(c), BASALT[Math.abs(c.i * 7 + c.j * 3) % BASALT.length], [c.x, c.foot, c.z]))
}

/** The earth of a bank: a block with its face cut ragged and its top sagging, as a sod bank weathers */
function bank(wide: number, tall: number, deep: number, seed: number): THREE.BufferGeometry {
  const g = new THREE.BoxGeometry(wide, tall, deep, 5, 2, 1)
  const p = g.attributes.position
  for (let i = 0; i < p.count; i++) {
    const [x, y, z] = [p.getX(i), p.getY(i), p.getZ(i)]
    const rough = noise2(x * 7 + seed, y * 9 + z * 5) - 0.5
    // The front bulges and crumbles; the top is highest in the middle and against the rock
    p.setXYZ(i, x, y + (y > 0 ? rough * 0.07 - Math.abs(x / wide) * 0.08 + (z < 0 ? 0.04 : 0) : 0), z + (z > 0 ? rough * 0.024 + (y > 0 ? 0.012 : -0.012) : 0))
  }
  g.computeVertexNormals()
  return g
}

/**
 * A burrow: the shelf of old turf that lies on a ledge against the rock behind it, as wide as the ledge, its face
 * cut off where it has slumped, with the dark mouth dug into the face and last year's grass hanging over the lip
 */
function burrowParts(ledge: Ledge, n: number): Part[] {
  const random = seededRandom(31 + n)
  const face = ledge.z + BURROW.face
  const [wide, tall, deep] = [COLUMN * 1.66, 0.33, INNER + BURROW.face + 0.05]
  const mouth = new THREE.CircleGeometry(1, 12, 0, Math.PI).scale(BURROW.wide, BURROW.high * 1.6, 1)
  const grass: Part[] = []
  for (let k = 0; k < 26; k++) {
    const [x, long] = [(random() - 0.5) * wide * 0.92, 0.05 + random() * 0.09]
    const hang = 1.2 + random() * 1.5
    grass.push(put(new THREE.CylinderGeometry(0.001, 0.008, long, 3, 1, true), STRAW[k % STRAW.length], [ledge.x + x, ledge.y + tall + 0.01 + Math.cos(hang) * long * 0.4, face + 0.03 + Math.sin(hang) * long * 0.4], [hang, (random() - 0.5) * 0.8, 0]))
  }
  return [
    ...made('plain', [
      put(bank(wide, tall, deep, n * 3.1), EARTH, [ledge.x, ledge.y + tall / 2 - 0.02, face - deep / 2]),
      put(bank(wide + 0.03, 0.1, deep + 0.05, n * 5.3 + 1), TURF, [ledge.x, ledge.y + tall, face - deep / 2 + 0.02]),
      put(mouth, DARK, [ledge.x, ledge.y + 0.005, face + 0.026]),
    ]),
    ...grass,
  ]
}

/** Lengths of column that have come away and lie broken at the foot, half in the snow or the water */
function fallenParts(): Part[] {
  const random = seededRandom(23)
  const out: Part[] = []
  for (const [middle, rx, rz, count] of [[BLUFF, 5.7, 4.3, 22], [STACK, 2.7, 2.7, 8]] as const) {
    for (let k = 0; k < count; k++) {
      const a = (k / count) * Math.PI * 2 + random() * 0.4
      const far = 0.9 + random() * 0.3
      const [x, z] = [middle.x + Math.cos(a) * rx * far, middle.z + Math.sin(a) * rz * far]
      if (cragAt(x, z) > 0.4) continue
      const wide = COLUMN * (0.55 + random() * 0.4)
      // Most lie on their sides; a few stand as stubs
      const lying = random() < 0.7
      out.push(put(drum(0.4 + random() * 0.7, wide, k), BASALT[k % BASALT.length], [x, footAt(x, z) + (lying ? wide * 0.45 : 0.1), z], [lying ? Math.PI / 2 + (random() - 0.5) * 0.4 : (random() - 0.5) * 0.3, random() * 6, (random() - 0.5) * 0.3]))
    }
  }
  return out
}

/** Rocks fallen from the columns, lying round the foot of bluff and stack, in the snow and in the water */
function screeParts(shapes: THREE.BufferGeometry[]): Part[] {
  const random = seededRandom(9)
  const out: Part[] = []
  for (const [middle, rx, rz, count] of [[BLUFF, 6.1, 4.7, 11], [STACK, 3.0, 3.0, 4]] as const) {
    for (let k = 0; k < count; k++) {
      const a = (k / count) * Math.PI * 2 + random() * 0.3
      const far = 0.95 + random() * 0.22
      const [x, z] = [middle.x + Math.cos(a) * rx * far, middle.z + Math.sin(a) * rz * far]
      if (cragAt(x, z) > 0.5) continue
      const size = 0.28 + random() * 0.42
      out.push(put(rock(shapes, k * 3 + 1, [size * 1.1, size * 0.7, size * 0.9]), SCREE[k % SCREE.length], [x, footAt(x, z) + size * 0.15, z], [0, random() * 6, 0]))
    }
  }
  return out
}

/** Snow on what faces up and is out of the spray; below that the stone is wet, and bare */
export function weather(g: THREE.BufferGeometry): THREE.BufferGeometry {
  const { position: p, normal: n, color: c, aCoat: coat } = g.attributes
  for (let i = 0; i < p.count; i++) {
    const up = p.getY(i) - SEA_LEVEL
    const wet = 1 - smoothstep(0.25, 1.15, up + (noise2(p.getX(i) * 1.3, p.getZ(i) * 1.3) - 0.5) * 0.5)
    // The dark of a burrow's mouth stays dark
    const dark = c.getX(i) < 0.004
    const lie = dark ? 0 : smoothstep(0.55, 0.85, n.getY(i)) * (1 - wet)
    coat.setXYZ(i, 0.4, lie, wet)
  }
  return g
}

/** The whole cliff. `shapes` are the scanned rocks (woodStones' `unitShapes`). */
export function cliffGeometry(shapes: THREE.BufferGeometry[]): THREE.BufferGeometry {
  const g = weather(mergeKinds([...columnParts(), ...ledges().flatMap(burrowParts), ...fallenParts(), ...screeParts(shapes)]))
  g.computeBoundingSphere()
  return g
}

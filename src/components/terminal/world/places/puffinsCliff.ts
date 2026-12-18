import * as THREE from 'three'
import type { Part } from '../../room/geometry'
import { seededRandom } from '../../random'
import { SEA_LEVEL, noise2 } from '../terrain'
import { made } from './farmSurface'
import { boulder, put } from './lighthouseGeometry'
import { BLUFF, BURROW, COLUMN, STACK, columns, cragAt, footAt, ledges, type Ledge } from './puffinsLayout'
import { mergeKinds, rock } from './stoneSurface'

/**
 * The puffins' cliff as one geometry, in the world's own metres: the basalt columns, the banks of turf the burrows
 * are dug into with their dark mouths and a few blades of last year's grass, and scanned rocks fallen round the
 * foot. `weather` lays snow on what faces up and wets what the sea reaches.
 */

const BASALT = ['#7a7f89', '#868a92', '#6c717b', '#8c8c8e', '#757a80']
const SCREE = ['#7c8089', '#6e727a', '#86888c']
const [TURF, EARTH, STRAW] = ['#56602f', '#0b0907', '#b9ae72']
/** How far the columns go down under the snow or the water they stand in */
const ROOT = 1.1

const smoothstep = (a: number, b: number, v: number) => {
  const t = Math.min(1, Math.max(0, (v - a) / (b - a)))
  return t * t * (3 - 2 * t)
}

/** One column: six flat sides, its top a little out of level, no two quite the same width */
function column(c: { i: number; j: number; top: number }): THREE.BufferGeometry {
  const own = noise2(c.i * 3.7 + 1, c.j * 4.3)
  const tall = c.top + ROOT
  const g = new THREE.CylinderGeometry(COLUMN * (0.93 + 0.07 * own), COLUMN * 1.01, tall, 6, 1).rotateY(Math.PI / 6).toNonIndexed()
  const p = g.attributes.position
  const [sx, sz] = [(own - 0.5) * 0.16, (noise2(c.j * 2.9, c.i * 5.1) - 0.5) * 0.16]
  for (let n = 0; n < p.count; n++) if (p.getY(n) > 0) p.setY(n, p.getY(n) + p.getX(n) * sx + p.getZ(n) * sz)
  g.translate(0, (c.top - ROOT) / 2, 0)
  g.computeVertexNormals()
  return g
}

function columnParts(): Part[] {
  return made(
    'plain',
    columns().map((c) => put(column(c), BASALT[Math.abs(c.i * 7 + c.j * 3) % BASALT.length], [c.x, c.foot, c.z]))
  )
}

/** The bank of turf behind a ledge, cut off flat in front, with the mouth of the burrow in the cut and grass over it */
function burrowParts(ledge: Ledge, n: number): Part[] {
  const random = seededRandom(31 + n)
  const bank = boulder(0.34, n * 5 + 2, [0.95, 0.92, 0.7], 2)
  const p = bank.attributes.position
  for (let i = 0; i < p.count; i++) p.setZ(i, Math.min(p.getZ(i), 0.15))
  const face = ledge.z + BURROW.face
  const mouth = new THREE.CircleGeometry(1, 12).scale(BURROW.wide, BURROW.high, 1)
  const grass: Part[] = []
  for (let k = 0; k < 7; k++) {
    const [x, tall] = [(random() - 0.5) * 0.5, 0.16 + random() * 0.12]
    grass.push(put(new THREE.CylinderGeometry(0.002, 0.011, tall, 3, 1, true), STRAW, [ledge.x + x, ledge.y + 0.3 - Math.abs(x) * 0.25 + tall * 0.3, face - 0.05 - random() * 0.1], [0.5 + random() * 0.5, (random() - 0.5) * 1.5, 0]))
  }
  return made('plain', [put(bank, TURF, [ledge.x, ledge.y + 0.06, face - 0.15]), put(mouth, EARTH, [ledge.x, ledge.y + BURROW.high * 0.9, face + 0.004]), ...grass])
}

/** Rocks fallen from the columns, lying round the foot of bluff and stack, in the snow and in the water */
function screeParts(shapes: THREE.BufferGeometry[]): Part[] {
  const random = seededRandom(9)
  const out: Part[] = []
  for (const [middle, rx, rz, count] of [[BLUFF, 5.9, 4.5, 16], [STACK, 2.9, 2.9, 6]] as const) {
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
    const dark = c.getX(i) < 0.01
    const lie = dark ? 0 : smoothstep(0.55, 0.85, n.getY(i)) * (1 - wet)
    coat.setXYZ(i, 0.4, lie, wet)
  }
  return g
}

/** The whole cliff. `shapes` are the scanned rocks (woodStones' `unitShapes`). */
export function cliffGeometry(shapes: THREE.BufferGeometry[]): THREE.BufferGeometry {
  const g = weather(mergeKinds([...columnParts(), ...ledges().flatMap(burrowParts), ...screeParts(shapes)]))
  g.computeBoundingSphere()
  return g
}

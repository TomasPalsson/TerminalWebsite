import * as THREE from 'three'
import { toCreasedNormals } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { seededRandom } from '../../random'
import type { Column } from './iceCaveLayout'

/** Hexagonal basalt organ pipes: unit radius and height, corners worn round, tops broken, snow lying on them */

const CORNER = 0.13
const LEVELS = [0, 1]

/** The twelve points of a hexagon whose corners are worn off */
function wornHexagon(): [number, number][] {
  const out: [number, number][] = []
  for (let c = 0; c < 6; c++) {
    const [a, b, d] = [(c * Math.PI) / 3, ((c + 1) * Math.PI) / 3, ((c - 1) * Math.PI) / 3]
    const p = [Math.cos(a), Math.sin(a)]
    const [n, q] = [[Math.cos(b), Math.sin(b)], [Math.cos(d), Math.sin(d)]]
    out.push([p[0] + (q[0] - p[0]) * CORNER, p[1] + (q[1] - p[1]) * CORNER], [p[0] + (n[0] - p[0]) * CORNER, p[1] + (n[1] - p[1]) * CORNER])
  }
  return out
}

/** How far the top of a pipe has broken away at a point of its outline, in metres: a slanted fracture with a bite out of it */
function breakAt(x: number, z: number, tilt: number, bite: number): number {
  const slant = -(0.5 + 0.5 * (x * Math.cos(tilt) + z * Math.sin(tilt))) * 0.42
  const notch = -Math.max(0, 0.34 - Math.hypot(x - Math.cos(bite), z - Math.sin(bite)) * 0.55) * 0.9
  return slant + notch
}

/** One pipe, rings stacked along y; `aBreak` is how many metres a vertex is pulled down by the fracture. */
export function columnGeometry(): THREE.BufferGeometry {
  const random = seededRandom(9)
  const outline = wornHexagon()
  const [tilt, bite] = [0.9, 4.1]
  const pos: number[] = []
  const brk: number[] = []
  LEVELS.forEach((y, li) => {
    const sway = 1 + (li === 0 || li === LEVELS.length - 1 ? 0 : (random() - 0.5) * 0.06)
    outline.forEach(([x, z]) => {
      pos.push(x * sway, y, z * sway)
      brk.push(li === LEVELS.length - 1 ? breakAt(x, z, tilt, bite) : li === LEVELS.length - 2 ? breakAt(x, z, tilt, bite) * 0.25 : 0)
    })
  })
  // The middle of the broken top
  const n = outline.length
  pos.push(0, 1, 0)
  brk.push(breakAt(0, 0, tilt, bite))
  const idx: number[] = []
  for (let l = 0; l < LEVELS.length - 1; l++) {
    for (let i = 0; i < n; i++) {
      const [a, b, c, d] = [l * n + i, l * n + ((i + 1) % n), (l + 1) * n + i, (l + 1) * n + ((i + 1) % n)]
      idx.push(a, c, b, b, c, d)
    }
  }
  const top = LEVELS.length * n
  for (let i = 0; i < n; i++) {
    idx.push(top, (LEVELS.length - 1) * n + ((i + 1) % n), (LEVELS.length - 1) * n + i)
  }
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  g.setAttribute('aBreak', new THREE.Float32BufferAttribute(brk, 1))
  g.setIndex(idx)
  return toCreasedNormals(g, 0.4)
}

/** The rings of a cap from its rim up (how wide, how high, how lumpy), and of the plain one that stands in for it from far off */
const CAP: [number, number, number][] = [[1.1, 0.0, -0.04], [0.92, 0.09, 0.06], [0.5, 0.2, 0.14]]
const CAP_FAR: [number, number, number][] = [[1.1, 0.0, 0], [0.8, 0.14, 0]]

/**
 * A drift of snow on a broken top: the same outline as the fracture, thickened and lumpy, in metres. `far` is the
 * same drift in a fifth of the triangles, for a wall seen from across the valley.
 */
export function snowCapGeometry(far = false): THREE.BufferGeometry {
  const random = seededRandom(21)
  const outline = far ? wornHexagon().filter((_, i) => i % 2 === 0) : wornHexagon()
  const [tilt, bite] = [0.9, 4.1]
  const pos: number[] = []
  const rings = far ? CAP_FAR : CAP
  rings.forEach(([scale, rise, lump]) => {
    outline.forEach(([x, z]) => {
      pos.push(x * scale, breakAt(x * 0.9, z * 0.9, tilt, bite) + rise + (random() - 0.5) * lump * 0.5, z * scale)
    })
  })
  const n = outline.length
  pos.push(0, breakAt(0, 0, tilt, bite) + 0.25, 0)
  const idx: number[] = []
  for (let l = 0; l < rings.length - 1; l++) {
    for (let i = 0; i < n; i++) {
      const [a, b, c, d] = [l * n + i, l * n + ((i + 1) % n), (l + 1) * n + i, (l + 1) * n + ((i + 1) % n)]
      idx.push(a, b, c, b, d, c)
    }
  }
  for (let i = 0; i < n; i++) idx.push((rings.length - 1) * n + i, (rings.length - 1) * n + ((i + 1) % n), rings.length * n)
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  g.setIndex(idx)
  g.computeVertexNormals()
  return g
}

/** Per-instance matrices: pipes scale by their height, snow only by their width, and sits on the top */
export function columnMatrices(columns: Column[]): { pipes: THREE.Matrix4[]; caps: THREE.Matrix4[] } {
  const [q, p, s] = [new THREE.Quaternion(), new THREE.Vector3(), new THREE.Vector3()]
  const up = new THREE.Vector3(0, 1, 0)
  const pipes: THREE.Matrix4[] = []
  const caps: THREE.Matrix4[] = []
  for (const c of columns) {
    q.setFromAxisAngle(up, c.yaw)
    pipes.push(new THREE.Matrix4().compose(p.set(c.x, c.base, c.z), q, s.set(c.r, c.h, c.r)))
    caps.push(new THREE.Matrix4().compose(p.set(c.x, c.base + c.h, c.z), q, s.set(c.r, 1, c.r)))
  }
  return { pipes, caps }
}

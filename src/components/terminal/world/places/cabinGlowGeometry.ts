import * as THREE from 'three'
import { seededRandom } from '../../random'
import { stringsOnce } from './cabinBulbs'
import { GROUND, WINDOW, X_OUT, Z_MID, Z_NORTH, Z_SOUTH } from './cabinDims'
import { ATTIC_Y } from './cabinWalls'
import type { Vec3 } from './cabinGeo'
import { PAINT } from './cabinPaint'
import { LANTERN } from './cabinProps'
import { KIND } from './cabinGlowShader'

type Vec4 = [number, number, number, number]
const NONE: Vec4 = [0, 0, 0, 0]
const CORNERS: [number, number][] = [[0, 0], [1, 0], [1, 1], [0, 1]]

/** A pool of light: its centre, the two half-extents it spreads along, and a colour with a phase for its flicker */
type Pool = { at: Vec3; ax: Vec3; ay: Vec3; rgb: Vec3; phase: number }

const FLOOR_POOL = GROUND + 0.02
const POOLS: Pool[] = [
  // The window's light on the snow in front of it, and a little on the wall round it
  { at: [0, FLOOR_POOL, Z_NORTH - 1.7], ax: [4.6, 0, 0], ay: [0, 0, 2.6], rgb: [1.1, 0.62, 0.26], phase: 0.3 },
  { at: [0, WINDOW.y, Z_NORTH - 0.03], ax: [3.9, 0, 0], ay: [0, 1.9, 0], rgb: [0.5, 0.28, 0.1], phase: 1.2 },
  // The lantern on the ground by the steps and on the boards behind it
  { at: [LANTERN.x - 0.2, FLOOR_POOL, Z_SOUTH + 1.0], ax: [2.2, 0, 0], ay: [0, 0, 2.0], rgb: [0.9, 0.46, 0.16], phase: 2.6 },
  { at: [LANTERN.x, 0.85, Z_SOUTH + 0.03], ax: [1.5, 0, 0], ay: [0, 1.5, 0], rgb: [0.6, 0.3, 0.1], phase: 4.1 },
  // The strings under the eaves wash the boards beneath them
  { at: [0, 2.0, Z_SOUTH + 0.03], ax: [3.6, 0, 0], ay: [0, 1.3, 0], rgb: [0.55, 0.3, 0.1], phase: 5.5 },
  // Light falling on the ends of the logs and the bench
  { at: [2.84, 0.1, Z_SOUTH + 0.8], ax: [0.85, 0, 0], ay: [0, 0.95, 0], rgb: [0.16, 0.09, 0.03], phase: 8.1 },
  // Under the strings, the ground in front of the bench and the woodpile
  { at: [0.9, FLOOR_POOL, Z_SOUTH + 1.3], ax: [3.2, 0, 0], ay: [0, 0, 1.7], rgb: [0.42, 0.22, 0.08], phase: 7.2 },
  { at: [0, 2.0, Z_NORTH - 0.03], ax: [3.6, 0, 0], ay: [0, 1.3, 0], rgb: [0.55, 0.3, 0.1], phase: 6.3 },
]

/** Collects quads, each with the attributes the glow shader reads */
class Quads {
  pos: number[] = []
  uv: number[] = []
  kind: number[] = []
  a: number[] = []
  b: number[] = []
  index: number[] = []

  add(corners: Vec3[], uvs: [number, number][], kind: number, a: Vec4 = NONE, b: Vec4 = NONE) {
    const base = this.kind.length
    corners.forEach((p, i) => {
      this.pos.push(...p)
      this.uv.push(...uvs[i])
      this.kind.push(kind)
      this.a.push(...a)
      this.b.push(...b)
    })
    this.index.push(base, base + 1, base + 2, base, base + 2, base + 3)
  }

  geometry(): THREE.BufferGeometry {
    const g = new THREE.BufferGeometry()
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3))
    g.setAttribute('uv', new THREE.Float32BufferAttribute(this.uv, 2))
    g.setAttribute('aKind', new THREE.Float32BufferAttribute(this.kind, 1))
    g.setAttribute('aA', new THREE.Float32BufferAttribute(this.a, 4))
    g.setAttribute('aB', new THREE.Float32BufferAttribute(this.b, 4))
    g.setIndex(this.index)
    return g
  }
}

/** The room behind the window: two layers across its cross-section and the pane of frosted glass in front of both */
function windowQuads(q: Quads) {
  const [bottom, top] = [PAINT.top - PAINT.h, PAINT.top]
  // World x runs the other way to the viewer's right, and the painted layers are drawn as the viewer sees them
  const layer = (z: number, kind: number) =>
    q.add([[3.2, bottom, z], [-3.2, bottom, z], [-3.2, top, z], [3.2, top, z]], CORNERS, kind)
  layer(0.9, KIND.back)
  layer(-0.45, KIND.front)
  const [x, y0, y1, z] = [WINDOW.w / 2, WINDOW.y - WINDOW.h / 2, WINDOW.y + WINDOW.h / 2, WINDOW.z - 0.01]
  q.add([[x, y0, z], [-x, y0, z], [-x, y1, z], [x, y1, z]], CORNERS, KIND.glass)
}

function spriteQuads(q: Quads) {
  for (const { at, ax, ay, rgb, phase } of POOLS) {
    const corner = (a: number, b: number): Vec3 => [at[0] + ax[0] * a + ay[0] * b, at[1] + ax[1] * a + ay[1] * b, at[2] + ax[2] * a + ay[2] * b]
    q.add([corner(-1, -1), corner(1, -1), corner(1, 1), corner(-1, 1)], CORNERS, KIND.pool, NONE, [...rgb, phase])
  }
  const random = seededRandom(9)
  const puffs = 30
  for (let i = 0; i < puffs; i++) {
    q.add([[0, 0, 0], [0, 0, 0], [0, 0, 0], [0, 0, 0]], CORNERS, KIND.smoke, [i / puffs, random(), random(), random()])
  }
  // The round windows in the gables, lit from a lamp up in the loft
  for (const sx of [-1, 1]) {
    const at: Vec3 = [sx * (X_OUT + 0.03), ATTIC_Y, Z_MID]
    q.add([at, at, at, at], CORNERS, KIND.bulb, [0.6, 3.3 + sx, 0, 0], [1.0, 0.6, 0.25, 0])
  }
  for (const { at, size, tint, phase } of stringsOnce().bulbs) {
    q.add([at, at, at, at], CORNERS, KIND.bulb, [size, phase, 0, 0], [...tint, 0])
  }
}

/** Everything that glows, as one geometry: the lit room, the pools of light on snow and boards, bulbs, and the smoke */
export function glowGeometry(): THREE.BufferGeometry {
  const q = new Quads()
  windowQuads(q)
  spriteQuads(q)
  return q.geometry()
}

import * as THREE from 'three'
import { box, lathe, rod, tube, type Part } from '../../room/geometry'
import { boulder, put } from './lighthouseGeometry'

/** The keeper's hut stands here, in the tower's frame, and its door and window look at the way in */
export const HUT = { x: 7.2, z: 1.4, w: 4.2, d: 3.3, wall: 2.4 }
const BASE_Y = 0.32
const WALL_TOP = BASE_Y + HUT.wall
const WALL = '#bfbbad'
const ROOF = '#2b2f36'
const WOOD = '#2c1d14'

/** Triangle filling the gable end under the roof */
function gable(): THREE.BufferGeometry {
  const shape = new THREE.Shape([new THREE.Vector2(-HUT.d / 2, 0), new THREE.Vector2(HUT.d / 2, 0), new THREE.Vector2(0, 1.05)])
  return new THREE.ExtrudeGeometry(shape, { depth: HUT.w - 0.1, bevelEnabled: false }).translate(0, 0, -(HUT.w - 0.1) / 2).rotateY(Math.PI / 2)
}

function roofParts(): Part[] {
  const [alpha, span] = [0.5, 2.3]
  const out: Part[] = []
  for (const s of [1, -1]) {
    const c: [number, number, number] = [HUT.x, WALL_TOP + 0.14 + (span / 2) * Math.sin(alpha), HUT.z + s * (HUT.d / 2 + 0.28 - (span / 2) * Math.cos(alpha))]
    out.push(put(box(HUT.w + 0.6, 0.12, span, 0.04), ROOF, c, [s * alpha + (s > 0 ? 0.01 : -0.02), 0, 0]))
    // The snow on it hangs over the eave in a lip, with icicles
    out.push(put(box(HUT.w + 0.7, 0.2, span - 0.1, 0.09), '#dfe9f5', [c[0] + 0.03, c[1] + 0.13, c[2] + s * 0.02], [s * alpha, 0, 0]))
    for (let i = 0; i < 9; i++) out.push(put(new THREE.CylinderGeometry(0.03, 0, 0.16 + ((i * 7) % 5) * 0.07, 6), '#cfe9f6', [HUT.x - 2 + i * 0.5, WALL_TOP - 0.05, HUT.z + s * (HUT.d / 2 + 0.3)]))
  }
  out.push(put(gable(), WALL, [HUT.x, WALL_TOP, HUT.z]))
  return out
}

/** Window and door on the +z face; the pane itself is in `hutWindow`, lit */
function front(): Part[] {
  const fz = HUT.z + HUT.d / 2
  const frame = (x: number, y: number, w: number, h: number): Part[] => [
    put(box(w + 0.18, 0.1, 0.16, 0.001), '#d6d3c7', [x, y + h / 2 + 0.05, fz + 0.03]),
    put(box(w + 0.2, 0.08, 0.2, 0.001), '#d6d3c7', [x, y - h / 2 - 0.04, fz + 0.05]),
    put(box(0.08, h, 0.12, 0.001), '#d6d3c7', [x - w / 2 - 0.04, y, fz + 0.02]),
    put(box(0.08, h, 0.12, 0.001), '#d6d3c7', [x + w / 2 + 0.04, y, fz + 0.02]),
    put(box(0.04, h, 0.05, 0.001), WOOD, [x, y, fz + 0.05]),
    put(box(w, 0.04, 0.05, 0.001), WOOD, [x, y + 0.12, fz + 0.05]),
  ]
  return [
    ...frame(HUT.x - 1.05, 1.55, 0.95, 0.9),
    put(box(0.9, 1.9, 0.1, 0.001), WOOD, [HUT.x + 1.0, BASE_Y + 0.95, fz + 0.03]),
    put(box(0.1, 0.1, 0.12, 0.001), '#7b7567', [HUT.x + 1.3, BASE_Y + 0.95, fz + 0.1]),
    put(box(1.4, 0.18, 0.6, 0.05), '#858995', [HUT.x + 1.0, BASE_Y + 0.09, fz + 0.3]),
    put(box(1.1, 0.14, 0.4, 0.05), '#858995', [HUT.x + 1.0, BASE_Y + 0.0, fz + 0.62]),
  ]
}

/** What stands around the hut: chimney, pots, bench, an upturned boat, a rowing oar, a coil of rope */
function yardParts(): Part[] {
  const [bx, bz] = [HUT.x - 0.5, HUT.z + HUT.d / 2 + 2.6]
  const hull = new THREE.SphereGeometry(1, 28, 14, 0, Math.PI * 2, 0, Math.PI / 2).scale(1.45, 0.52, 0.62)
  return [
    put(box(HUT.w + 0.3, BASE_Y + 0.1, HUT.d + 0.3, 0.06), '#858995', [HUT.x, (BASE_Y + 0.1) / 2 - 0.05, HUT.z]),
    put(box(HUT.w, HUT.wall, HUT.d, 0.05), WALL, [HUT.x, BASE_Y + HUT.wall / 2, HUT.z]),
    put(box(0.55, 1.6, 0.55, 0.05), '#6b5c52', [HUT.x - 1.2, WALL_TOP + 1.05, HUT.z - 0.5]),
    put(box(0.7, 0.14, 0.7, 0.05), '#dfe9f5', [HUT.x - 1.2, WALL_TOP + 1.88, HUT.z - 0.5]),
    // Upturned rowing boat with its keel snowed over, and a pair of oars against the wall
    put(hull, '#27384a', [bx, 0.0, bz], [0, 0.35, 0.03]),
    put(box(2.7, 0.06, 0.1, 0.001), '#7a6a52', [bx, 0.5, bz], [0, 0.35, 0.03]),
    put(rod(0.025, 2.6, 6), '#7a6a52', [HUT.x + 2.25, 1.3, HUT.z + 0.7], [0.06, 0, 0.18]),
    put(box(0.14, 0.7, 0.03, 0.001), '#7a6a52', [HUT.x + 2.4, 0.4, HUT.z + 0.7], [0.06, 0, 0.18]),
    // Lobster pots, two high
    put(box(0.7, 0.4, 0.5, 0.06), '#5a4630', [HUT.x + 2.6, 0.2, HUT.z - 0.4], [0, 0.4, 0]),
    put(box(0.7, 0.4, 0.5, 0.06), '#5a4630', [HUT.x + 2.55, 0.6, HUT.z - 0.4], [0, 0.55, 0]),
    put(boulder(0.34, 4, [1.2, 0.5, 1.2]), '#c64a1e', [HUT.x + 2.6, 0.26, HUT.z + 0.4]),
    put(lathe([[0.2, 0], [0.22, 0.06], [0.2, 0.12]], 14), '#2a2d33', [HUT.x + 2.6, 0.2, HUT.z + 0.4]),
    // A bench by the door
    put(box(1.3, 0.07, 0.34, 0.001), '#4a3a2a', [HUT.x - 0.1, 0.46, HUT.z + HUT.d / 2 + 0.35]),
    put(box(0.07, 0.46, 0.3, 0.001), '#2a2d33', [HUT.x - 0.65, 0.23, HUT.z + HUT.d / 2 + 0.35]),
    put(box(0.07, 0.46, 0.3, 0.001), '#2a2d33', [HUT.x + 0.45, 0.23, HUT.z + HUT.d / 2 + 0.35]),
    // Rope coiled by the door, and a lamp hung over it
    put(new THREE.TorusGeometry(0.2, 0.045, 6, 20).rotateX(Math.PI / 2), '#6e5a3a', [HUT.x + 0.1, 0.1, HUT.z + HUT.d / 2 + 1.0]),
    put(tube([[HUT.x + 1.6, WALL_TOP - 0.2, HUT.z + HUT.d / 2 + 0.1], [HUT.x + 1.6, WALL_TOP - 0.38, HUT.z + HUT.d / 2 + 0.3]], 0.012, 4), '#15161a', [0, 0, 0]),
  ]
}

/** The lit window pane and the small lamp by the door: bright colours that `weather` turns to light */
const hutGlow = (): Part[] => [
  put(box(0.86, 0.8, 0.04, 0.001), '#ffb45c', [HUT.x - 1.05, 1.55, HUT.z + HUT.d / 2 + 0.0]),
  put(new THREE.SphereGeometry(0.07, 10, 8), '#ffd9a0', [HUT.x + 1.6, WALL_TOP - 0.46, HUT.z + HUT.d / 2 + 0.3]),
]

/** The blind back wall: a dark window with its shutter hung open, and the winter's firewood stacked under the eave */
function backParts(): Part[] {
  const bz = HUT.z - HUT.d / 2
  const logs: Part[] = []
  for (let row = 0; row < 4; row++) {
    for (let i = 0; i < 7 - row; i++) {
      const x = HUT.x - 1.7 + row * 0.12 + i * 0.27
      logs.push(put(new THREE.CylinderGeometry(0.115, 0.115, 0.85, 7, 1, true).rotateX(Math.PI / 2), i % 2 ? '#5b4630' : '#4a3828', [x, 0.13 + row * 0.215, bz - 0.5 + ((i * 7) % 3) * 0.03]))
    }
  }
  return [
    ...logs,
    put(box(0.8, 0.8, 0.04, 0.001), '#0c1016', [HUT.x + 0.9, 1.65, bz - 0.01]),
    put(box(0.94, 0.07, 0.1, 0.001), '#d6d3c7', [HUT.x + 0.9, 2.08, bz - 0.04]),
    put(box(0.94, 0.07, 0.14, 0.001), '#d6d3c7', [HUT.x + 0.9, 1.22, bz - 0.06]),
    put(box(0.46, 0.8, 0.04, 0.001), '#3b5a4a', [HUT.x + 1.35, 1.65, bz - 0.12], [0, 0.9, 0]),
    put(box(0.2, 0.6, 0.12, 0.04), '#dfe9f5', [HUT.x - 1.2, 0.0, bz - 0.7]),
  ]
}

export const hutParts = (): Part[] => [...yardParts(), ...roofParts(), ...front(), ...backParts(), ...hutGlow()]

export const WINDOW_AT: [number, number, number] = [HUT.x - 1.05, 1.55, HUT.z + HUT.d / 2 + 0.8]
export const HUT_SOLID = { x: HUT.x, z: HUT.z, w: HUT.w + 0.3, d: HUT.d + 0.3 }

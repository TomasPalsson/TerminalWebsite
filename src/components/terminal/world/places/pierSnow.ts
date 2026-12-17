import * as THREE from 'three'
import { noise2, smoothstep } from '../terrain'
import { HALF, PX, ROD, TOP, Z0, Z1 } from './pierLayout'

/** Mounds banked against what stands on the boards: x, z, radius, height */
const DRIFTS: [number, number, number, number][] = [
  [PX - 0.85, -45.4, 0.75, 0.1], [PX + 0.9, -47.2, 0.55, 0.07], [ROD.x, ROD.z, 0.45, 0.06],
  [PX - 1.0, -39.5, 0.4, 0.07], [PX + 1.1, -55, 0.4, 0.07], [PX + 1.1, -52.2, 0.4, 0.07],
]

/** Columns of the skin, across the boards: fine where the path runs, coarse out on the banks */
const COLUMNS = [-1.19, -1.02, -0.86, -0.7, -0.55, -0.4, -0.27, -0.14, 0, 0.14, 0.27, 0.4, 0.55, 0.7, 0.86, 1.02, 1.19]
const ROW = 0.125
const SNOW = new THREE.Color('#dfe9f5')
const PACKED = new THREE.Color('#aab5c6')

/** Where people walk: the line of the path at this z */
const pathAt = (z: number) => 0.2 * Math.sin(z * 0.23) + 0.1 * Math.sin(z * 0.61 + 2)

/** Depth of snow and how trodden it is, at a point on the boards */
function snowAt(x: number, z: number): { h: number; pack: number } {
  const e = Math.abs(x - PX) / HALF
  // The path, and the patch worn bare in front of the bench and the rod
  const apron = 1 - smoothstep(0.55, 1.0, Math.hypot((x - PX - 0.15) / 1.0, (z - Z1 - 1.7) / 1.3))
  const trod = Math.max(apron, 1 - smoothstep(0.38, 0.8, Math.abs(x - PX - pathAt(z))))
  const banked = smoothstep(0.3, 0.95, e)
  const waves = 0.005 * Math.sin(z * 11 + x * 2.5 + 6 * noise2(x * 1.7, z * 0.9)) * banked
  const bank = 0.016 + waves + banked * (0.03 + 0.045 * noise2(x * 1.9 + 3, z * 0.8))
  // Where boots have worn the boards bare, with a skin of frost lying in patches
  const frost = 0.003 + 0.045 * Math.max(0, noise2(x * 4 + 9, z * 3) - 0.62)
  let h = bank * (1 - trod) + frost * trod
  for (const [dx, dz, r, top] of DRIFTS) h += top * Math.exp(-(((x - dx) ** 2 + (z - dz) ** 2) / (r * r)) * 1.4)
  // The wind scours the far end
  return { h: h * (0.8 + 0.2 * smoothstep(Z1, Z0, z)), pack: trod }
}

/** The snow lying on the boards as one skin: bare and trodden down the middle, banked at the edges */
export function snowSkin(): THREE.BufferGeometry {
  const rows = Math.round((Z0 - Z1 + 0.8) / ROW)
  const cols = COLUMNS.length
  const pos = new Float32Array(cols * (rows + 1) * 3)
  const col = new Float32Array(pos.length)
  const tint = new THREE.Color()
  for (let j = 0; j <= rows; j++) {
    COLUMNS.forEach((dx, i) => {
      const [x, z] = [PX + dx, Z0 + 0.5 - j * ROW]
      const { h, pack } = snowAt(x, z)
      const k = (j * cols + i) * 3
      // Sunk below the boards where it is only a dusting, so the wood shows through
      // Rolled over the edge, so the bank has a lip instead of a wall
      pos.set([x, TOP + h - 0.011 - smoothstep(1.06, 1.19, Math.abs(dx)) * (0.03 + 0.5 * h), z], k)
      tint.copy(SNOW).lerp(PACKED, pack * 0.7)
      col.set([tint.r, tint.g, tint.b], k)
    })
  }
  const index: number[] = []
  for (let j = 0; j < rows; j++) {
    for (let i = 0; i < cols - 1; i++) {
      const a = j * cols + i
      index.push(a, a + 1, a + cols, a + 1, a + cols + 1, a + cols)
    }
  }
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3))
  g.setAttribute('color', new THREE.BufferAttribute(col, 3))
  g.setIndex(index)
  g.computeVertexNormals()
  const flat = g.toNonIndexed()
  const uv = new Float32Array(flat.attributes.position.count * 2)
  for (let i = 0; i < flat.attributes.position.count; i++) uv.set([flat.attributes.position.getX(i) * 4, flat.attributes.position.getZ(i) * 4], i * 2)
  flat.setAttribute('uv', new THREE.BufferAttribute(uv, 2))
  return flat
}

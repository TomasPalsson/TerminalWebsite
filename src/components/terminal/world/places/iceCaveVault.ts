import * as THREE from 'three'
import { APEX, APSE, BACK, CZ, FLOOR, HALF, MOUTH, apse } from './iceCaveLayout'

/** The hall: scalloped ice over a squarish arch, rock below, and the floor, one skin from the mouth to the dome */

const NX = 56
const NT = 44
const FLOOR_LIFT = 0.03
const SQUARE_POW = 2 / 2.6

/** A cheap two-nearest-points distance on a plane: dimples and the ridges between them */
function cells(u: number, v: number): [number, number] {
  const [iu, iv] = [Math.floor(u), Math.floor(v)]
  let [f1, f2] = [9, 9]
  for (let a = -1; a <= 1; a++) {
    for (let b = -1; b <= 1; b++) {
      const h = Math.sin((iu + a) * 127.1 + (iv + b) * 311.7) * 43758.5453
      const h2 = Math.sin((iu + a) * 269.5 + (iv + b) * 183.3) * 43758.5453
      const [px, py] = [iu + a + (h - Math.floor(h)), iv + b + (h2 - Math.floor(h2))]
      const d = Math.hypot(px - u, py - v)
      if (d < f1) [f1, f2] = [d, f1]
      else if (d < f2) f2 = d
    }
  }
  return [f1, f2]
}

const smooth = (lo: number, hi: number, v: number) => {
  const t = Math.min(1, Math.max(0, (v - lo) / (hi - lo)))
  return t * t * (3 - 2 * t)
}

/** Scallop relief at a place on the skin: 0 in a dimple, 1 on a ridge */
export function scallop(x: number, s: number): number {
  const [f1, f2] = cells(x / 0.72, s / 0.72)
  return (1 - smooth(0, 0.3, f2 - f1)) ** 1.2 * (0.55 + 0.45 * smooth(0.1, 0.6, f1))
}

type Skin = { pos: number[]; uv: number[]; ridge: number[]; idx: number[] }

function arch(skin: Skin) {
  const x0 = MOUTH - 0.05
  for (let i = 0; i <= NX; i++) {
    const x = x0 + ((BACK - x0) * i) / NX
    const k = apse(x)
    let arc = 0
    let prev: [number, number] | null = null
    for (let j = 0; j <= NT; j++) {
      const th = (Math.PI * j) / NT
      const [c, sn] = [Math.cos(th), Math.sin(th)]
      const zp = -HALF * k * Math.sign(c) * Math.abs(c) ** SQUARE_POW
      const y = APEX * k * sn ** SQUARE_POW
      if (prev) arc += Math.hypot(zp - prev[0], y - prev[1])
      prev = [zp, y]
      // The relief comes in gradually above the rock, so the skin has no step where it begins
      const ridge = scallop(x, arc) * smooth(1.1, 2, y)
      // Ridges hang lower than dimples: the ceiling is scalloped, not smooth
      const inward = 0.09 * ridge
      const [nz, ny] = [-zp / HALF, (APEX * k * 0.6 - y) / APEX]
      const len = Math.hypot(nz, ny) || 1
      skin.pos.push(x, FLOOR + FLOOR_LIFT + y + (ny / len) * inward, CZ + zp + (nz / len) * inward)
      skin.uv.push(x, arc)
      skin.ridge.push(ridge)
    }
  }
}

function ground(skin: Skin) {
  const base = skin.pos.length / 3
  const x0 = MOUTH - 0.05
  for (let i = 0; i <= NX; i++) {
    const x = x0 + ((BACK - x0) * i) / NX
    const k = apse(x)
    for (let j = 0; j <= 8; j++) {
      skin.pos.push(x, FLOOR + FLOOR_LIFT, CZ + HALF * k * (-1 + (2 * j) / 8))
      skin.uv.push(x, 90 + j)
      skin.ridge.push(0)
    }
  }
  return base
}

/** The whole inside of the cave as one mesh, normals pointing in */
export function vaultGeometry(): THREE.BufferGeometry {
  const skin: Skin = { pos: [], uv: [], ridge: [], idx: [] }
  arch(skin)
  const base = ground(skin)
  const row = NT + 1
  for (let i = 0; i < NX; i++) {
    for (let j = 0; j < NT; j++) {
      const a = i * row + j
      skin.idx.push(a, a + row, a + 1, a + 1, a + row, a + row + 1)
    }
  }
  for (let i = 0; i < NX; i++) {
    for (let j = 0; j < 8; j++) {
      const a = base + i * 9 + j
      skin.idx.push(a, a + 1, a + 9, a + 1, a + 10, a + 9)
    }
  }
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(skin.pos, 3))
  g.setAttribute('uv', new THREE.Float32BufferAttribute(skin.uv, 2))
  g.setAttribute('aRidge', new THREE.Float32BufferAttribute(skin.ridge, 1))
  g.setIndex(skin.idx)
  g.computeVertexNormals()
  return g
}

export const APSE_LENGTH = APSE

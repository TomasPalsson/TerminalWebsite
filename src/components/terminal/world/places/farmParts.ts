import type * as THREE from 'three'
import { box, type Part } from '../../room/geometry'
import { FX, FZ, HOUSE } from './farmLayout'
import { sawn } from './farmSurface'
import { levelOf } from '../terrain'

export type Vec3 = [number, number, number]

/** Level of the ground the houses stand on */
export const Y0 = levelOf('farm')

/** Farm-local coordinates to world: x from the farm's centre, height above its ground, z from the centre */
export const at = (lx: number, ly: number, lz: number): Vec3 => [FX + lx, Y0 + ly, FZ + lz]

/** A point on a house front: `dz` across from the middle of house `i`, `y` up, `out` metres in front of the boards */
export const onFront = (i: number, dz: number, y: number, out = 0): Vec3 => at(HOUSE.front - out, y, HOUSE.zs[i] + dz)

export const COLORS = {
  white: '#f2f5f7',
  ochre: '#d29a3a',
  door: '#5b4029',
  driftwood: '#8d867a',
  driftwoodDark: '#6a645a',
  iron: '#16171a',
  glass: '#16283a',
  snow: '#dfe9f5',
  ice: '#a9cfe0',
  hay: '#a68a43',
} as const

/** A tint nudged by `k` (0.9..1.1 style), so no two boards are quite the same paint */
export function shade(hex: string, k: number): string {
  const n = parseInt(hex.slice(1), 16)
  const ch = (shift: number) => Math.max(0, Math.min(255, Math.round(((n >> shift) & 255) * k)))
  return `#${((ch(16) << 16) | (ch(8) << 8) | ch(0)).toString(16).padStart(6, '0')}`
}

export const part = (shape: THREE.BufferGeometry, color: string, position: Vec3, turn?: Vec3): Part => ({ shape, color, at: position, turn })

/** A box: plain (12 triangles) unless it is big and soft enough to show its edges, then bevelled (108) */
export const cut = (w: number, h: number, d: number, round = 0) => sawn(box(w, h, d, round >= 0.025 ? 0.003 : 0))

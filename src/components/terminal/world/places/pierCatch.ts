import * as THREE from 'three'
import { lathe, mergeParts, tube, type Part } from '../../room/geometry'
import type { Catch } from './pierFishing'
import { blob, slab } from './pierShapes'

/** A fish lying on its side along x, head toward -x, belly on the planks */
function fish(length: number, height: number, back: string, flank: string, belly: string): Part[] {
  const [l, h] = [length / 2, height / 2]
  const t = h * 0.55
  return [
    { shape: blob(l, t, h), color: flank, at: [0, t, 0] },
    { shape: blob(l * 0.94, t * 1.04, h * 0.34), color: back, at: [0, t, -h * 0.66] },
    { shape: blob(l * 0.9, t * 0.9, h * 0.3), color: belly, at: [l * 0.04, t, h * 0.68] },
    { shape: new THREE.ConeGeometry(h * 1.0, l * 0.5, 3).rotateZ(Math.PI / 2).scale(1, 0.12, 1), color: back, at: [l * 1.18, t, 0] },
    { shape: blob(l * 0.2, t * 0.3, h * 0.45), color: back, at: [l * 0.1, t * 0.4, -h * 0.95] },
    { shape: blob(h * 0.17, h * 0.17, h * 0.17), color: '#0d0e10', at: [-l * 0.74, t * 1.5, -h * 0.1] },
    { shape: blob(h * 0.24, h * 0.1, h * 0.24), color: '#d9dcd6', at: [-l * 0.74, t * 1.25, -h * 0.1] },
  ]
}

const herring = () => fish(0.3, 0.075, '#2d4a5c', '#aeb9bf', '#dfe5e6')
const cod = () => [
  ...fish(0.56, 0.17, '#4b4a2f', '#8b8a5c', '#cfcab2'),
  { shape: tube([[-0.28, 0.02, 0.01], [-0.3, -0.0, 0.03], [-0.31, 0.0, 0.05]], 0.004, 4), color: '#6b6a44' },
]

function boot(): Part[] {
  const leather = '#3a2e22'
  return [
    { shape: slab(0.3, 0.035, 0.11, 0.012), color: '#17130f', at: [0, 0.018, 0] },
    { shape: slab(0.09, 0.03, 0.11, 0.012), color: '#17130f', at: [0.12, 0.05, 0] },
    { shape: blob(0.11, 0.06, 0.055), color: leather, at: [-0.07, 0.07, 0] },
    { shape: new THREE.CylinderGeometry(0.052, 0.062, 0.22, 12), color: leather, at: [0.07, 0.15, 0], turn: [0, 0, -0.12] },
    { shape: new THREE.CylinderGeometry(0.058, 0.058, 0.025, 12), color: '#2a2018', at: [0.09, 0.265, 0], turn: [0, 0, -0.12] },
    { shape: tube([[0.0, 0.1, 0.05], [-0.04, 0.12, 0.06], [-0.08, 0.1, 0.05]], 0.004, 4), color: '#cfc7b0' },
    { shape: tube([[0.1, 0.28, 0], [0.16, 0.2, 0.06], [0.22, 0.08, 0.08], [0.27, 0.03, 0.02]], 0.007, 4), color: '#2f5a33' },
  ]
}

const floppy = (): Part[] => [
  { shape: slab(0.09, 0.004, 0.09, 0.0), color: '#1b1c21', at: [0, 0.004, 0] },
  { shape: slab(0.05, 0.0045, 0.02), color: '#aeb4ba', at: [0, 0.0045, -0.03] },
  { shape: slab(0.06, 0.0045, 0.038), color: '#e6e1d0', at: [0, 0.0045, 0.02] },
  { shape: slab(0.05, 0.0049, 0.006), color: '#2d5a9a', at: [0, 0.0045, 0.033] },
]

const can = (): Part[] => [
  { shape: lathe([[0.001, -0.05], [0.032, -0.05], [0.035, -0.045], [0.035, 0.045], [0.032, 0.05], [0.001, 0.05]], 14).rotateZ(Math.PI / 2), color: '#a4a9ad', at: [0, 0.036, 0] },
  { shape: new THREE.CylinderGeometry(0.0365, 0.0365, 0.055, 14).rotateZ(Math.PI / 2), color: '#9c3b2a', at: [0, 0.036, 0] },
]

const BUILD: Record<Catch['id'], () => Part[]> = { herring, cod, boot, floppy, can }
const ENLARGE: Partial<Record<Catch['id'], number>> = { floppy: 1.6, can: 1.4 }
const cache = new Map<Catch['id'], THREE.BufferGeometry>()

/** What the line brought up, drawn lying on whatever it landed on (y = 0 is the underside) */
export function catchGeometry(id: Catch['id']): THREE.BufferGeometry {
  let g = cache.get(id)
  if (!g) {
    g = mergeParts(BUILD[id]())
    // The silly things are drawn bigger than life, or nobody would see them
    const k = ENLARGE[id] ?? 1
    g.scale(k, k, k)
    cache.set(id, g)
  }
  return g
}

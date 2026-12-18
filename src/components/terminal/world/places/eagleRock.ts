import * as THREE from 'three'
import { SEA_LEVEL, noise2, smoothstep } from '../terrain'
import { coat } from './sealsSkerry'

/**
 * The eagle's rock: one stack standing out of the fjord west of the seals' skerry, nine metres off the beach, where
 * nobody can walk up to it. Everything here is in the world's own metres; heights are above the sea.
 */
export const ROCK = { x: -34, z: -58 }
/** How high its top stands over the sea */
export const TOP = 1.9
/** No rock beyond this far from its middle, and how far down it goes where there is none */
export const REACH = 3.2
const DEEP = -1.2
/** How thick the beds of the stone are: it breaks off in slabs and stands in steps */
const BED = 0.32
/** The stack itself and the fallen slabs at its foot: where from the middle, half length and width, how high */
const LUMPS = [
  { x: 0, z: 0, a: 1.0, b: 0.85, top: TOP },
  { x: 1.25, z: 0.5, a: 1.0, b: 0.8, top: 0.75 },
  { x: -1.1, z: -0.7, a: 0.8, b: 0.7, top: 0.45 },
]

/** Height of the rock above the sea at a point of the world; well below zero where there is only water */
export function stackAt(x: number, z: number): number {
  const [dx, dz] = [x - ROCK.x, z - ROCK.z]
  if (Math.hypot(dx, dz) > REACH) return DEEP
  const ragged = 1 + 0.5 * (noise2(dx * 0.9 + 12, dz * 0.9 + 5) - 0.5) + 0.35 * (noise2(dx * 2.8 + 3, dz * 2.8 + 21) - 0.5)
  let h = DEEP
  for (const l of LUMPS) {
    const q = Math.hypot((dx - l.x) / l.a, (dz - l.z) / l.b) * ragged
    h = Math.max(h, l.top * (1 - 0.1 * q * q) - (l.top - DEEP) * smoothstep(0.5, 1.75, q))
  }
  const beds = h / BED + (noise2(dx * 0.6 + 50, dz * 0.6) - 0.5)
  const tread = Math.floor(beds)
  h = (tread + smoothstep(0.6, 0.95, beds - tread)) * BED - (noise2(dx * 0.6 + 50, dz * 0.6) - 0.5) * BED
  // Worn level where the bird sits
  h += (TOP - h) * smoothstep(0.75, 0.4, Math.hypot(dx, dz))
  return h + (noise2(dx * 4.1, dz * 4.1 + 5) - 0.5) * 0.05
}

/** One square of the rock's mesh, metres */
const CELL = 0.11

/** The rock as one mesh, coloured by vertex as the seals' skerry is; only what stands out of the water is kept */
export function rockGeometry(): THREE.BufferGeometry {
  const n = Math.ceil((REACH * 2) / CELL)
  const side = n + 1
  const [positions, colors, heights] = [new Float32Array(side * side * 3), new Float32Array(side * side * 3), new Float32Array(side * side)]
  const tint = new THREE.Color()
  for (let k = 0; k < side * side; k++) {
    const [x, z] = [ROCK.x - REACH + (k % side) * CELL, ROCK.z - REACH + Math.floor(k / side) * CELL]
    const h = (heights[k] = stackAt(x, z))
    const steep = Math.hypot(stackAt(x + 0.1, z) - stackAt(x - 0.1, z), stackAt(x, z + 0.1) - stackAt(x, z - 0.1)) / 0.2
    const lies = coat(h, steep, noise2(x * 2.3 + 11, z * 2.3 + h * 3), tint)
    positions.set([x, SEA_LEVEL + h, z], k * 3)
    colors.set([lies.r, lies.g, lies.b], k * 3)
  }
  const index: number[] = []
  for (let j = 0; j < n; j++) {
    for (let i = 0; i < n; i++) {
      const [a, b, c, d] = [j * side + i, j * side + i + 1, (j + 1) * side + i, (j + 1) * side + i + 1]
      if (Math.max(heights[a], heights[b], heights[c], heights[d]) > -0.4) index.push(a, c, b, b, c, d)
    }
  }
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.BufferAttribute(positions, 3))
  g.setAttribute('color', new THREE.BufferAttribute(colors, 3))
  g.setIndex(index)
  g.computeVertexNormals()
  g.computeBoundingSphere()
  return g
}

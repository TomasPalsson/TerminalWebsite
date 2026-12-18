import * as THREE from 'three'
import { SEA_LEVEL, noise2, smoothstep } from '../terrain'
import { REACH, SKERRY, rockAt } from './sealsLayout'

/** One square of the rock's mesh, metres */
const CELL = 0.13
/** Nothing is drawn deeper than this: the sea is not seen through */
const DROWNED = -0.4

const SNOW = new THREE.Color('#dfe9f5')
const ROCK = [new THREE.Color('#2b2e35'), new THREE.Color('#454850')]
const KELP = new THREE.Color('#0c0f0b')
const WRACK = new THREE.Color('#23210f')

/** What the rock is covered with at a height and a steepness: kelp where the sea washes it, wrack above that, snow on the flat tops */
export function coat(height: number, steep: number, grain: number, into: THREE.Color): THREE.Color {
  into.copy(ROCK[0]).lerp(ROCK[1], grain)
  into.lerp(WRACK, smoothstep(0.24, 0.1, height) * 0.8)
  into.lerp(KELP, smoothstep(0.13, 0.03, height))
  // Snow lies where it can: not on a slope, not where spray reaches
  const lies = smoothstep(0.2, 0.3, height + (grain - 0.5) * 0.08) * smoothstep(0.42, 0.24, steep)
  return into.lerp(SNOW, lies)
}

/** The skerry as one mesh in the world's own metres, coloured by vertex; only what stands out of the water is kept */
export function skerryGeometry(): THREE.BufferGeometry {
  const n = Math.ceil((REACH * 2) / CELL)
  const side = n + 1
  const positions = new Float32Array(side * side * 3)
  const colors = new Float32Array(side * side * 3)
  const heights = new Float32Array(side * side)
  const tint = new THREE.Color()
  for (let j = 0; j < side; j++) {
    for (let i = 0; i < side; i++) {
      const [x, z] = [SKERRY.x - REACH + i * CELL, SKERRY.z - REACH + j * CELL]
      const k = j * side + i
      const h = rockAt(x, z)
      heights[k] = h
      const steep = Math.hypot(rockAt(x + 0.12, z) - rockAt(x - 0.12, z), rockAt(x, z + 0.12) - rockAt(x, z - 0.12)) / 0.24
      const lies = coat(h, steep, noise2(x * 2.1 + 11, z * 2.1), tint)
      // Snow has thickness: it stands a little proud of the stone
      positions.set([x, SEA_LEVEL + h + 0.05 * smoothstep(0.5, 0.9, lies.b), z], k * 3)
      colors.set([lies.r, lies.g, lies.b], k * 3)
    }
  }
  const index: number[] = []
  for (let j = 0; j < n; j++) {
    for (let i = 0; i < n; i++) {
      const [a, b, c, d] = [j * side + i, j * side + i + 1, (j + 1) * side + i, (j + 1) * side + i + 1]
      if (Math.max(heights[a], heights[b], heights[c], heights[d]) < DROWNED) continue
      index.push(a, c, b, b, c, d)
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

/** Wet dark stone that shines a little, and snow that does not */
export function skerryMaterial(): THREE.MeshStandardMaterial {
  const material = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9 })
  material.onBeforeCompile = (shader) => {
    shader.fragmentShader = shader.fragmentShader.replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = mix(0.5, 0.92, smoothstep(0.08, 0.5, vColor.g));')
  }
  return material
}

'use client'

import React, { useMemo } from 'react'
import * as THREE from 'three'
import { LAND_LIGHT, LAND_PARS, LAND_SURFACE } from './landShader'
import { useScans, type Scans } from './scans'
import { snowTile } from './snowTile'
import { groundAt } from './terrain'
import { worldUniforms } from './worldUniforms'

const SIZE = 288
/** The land is cut into tiles so whatever is behind you is not drawn */
const TILES = 8
const CELLS = 40
const STEP = SIZE / TILES / CELLS

function tileGeometry(x0: number, z0: number): THREE.BufferGeometry {
  const n = CELLS + 1
  // A border of one cell gives the normals at the seams their neighbours
  const wide = n + 2
  const heights = new Float32Array(wide * wide)
  for (let j = 0; j < wide; j++) for (let i = 0; i < wide; i++) heights[j * wide + i] = groundAt(x0 + (i - 1) * STEP, z0 + (j - 1) * STEP)
  const at = (i: number, j: number) => heights[(j + 1) * wide + i + 1]
  const position = new Float32Array(n * n * 3)
  const normal = new Float32Array(n * n * 3)
  const v = new THREE.Vector3()
  for (let j = 0; j < n; j++)
    for (let i = 0; i < n; i++) {
      const k = (j * n + i) * 3
      position.set([x0 + i * STEP, at(i, j), z0 + j * STEP], k)
      v.set(at(i - 1, j) - at(i + 1, j), 2 * STEP, at(i, j - 1) - at(i, j + 1)).normalize().toArray(normal, k)
    }
  const index: number[] = []
  for (let j = 0; j < CELLS; j++) for (let i = 0; i < CELLS; i++) {
    const a = j * n + i
    index.push(a, a + n, a + 1, a + 1, a + n, a + n + 1)
  }
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.BufferAttribute(position, 3))
  g.setAttribute('normal', new THREE.BufferAttribute(normal, 3))
  g.setIndex(index)
  return g
}

/** Snow packed by the wind, glittering as you move; basalt where it is too steep to lie; black sand at the water (landShader.ts) */
export function snowMaterial(scans: Scans): THREE.MeshStandardMaterial {
  const material = new THREE.MeshStandardMaterial({ color: '#dfe9f5', roughness: 0.82, envMapIntensity: 0.35 })
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, {
      uTime: worldUniforms.uTime,
      uThrift: worldUniforms.uThrift,
      uAuroraTint: worldUniforms.uAuroraTint,
      uScanSnow: { value: scans.snow },
      uScanRock: { value: scans.rock },
      uScanTurf: { value: scans.turf },
      uScanShore: { value: scans.shore },
      uSnowTile: { value: snowTile() },
    })
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vPlace;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvPlace = (modelMatrix * vec4(position, 1.0)).xyz;')
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>\n${LAND_PARS}`)
      .replace('#include <normal_fragment_maps>', LAND_SURFACE)
      .replace('#include <lights_fragment_end>', `#include <lights_fragment_end>\n${LAND_LIGHT}`)
  }
  return material
}

/** All of the land, in tiles */
export function Terrain() {
  const tiles = useMemo(() => Array.from({ length: TILES * TILES }, (_, i) => tileGeometry(-SIZE / 2 + ((i % TILES) * SIZE) / TILES, -SIZE / 2 + (Math.floor(i / TILES) * SIZE) / TILES)), [])
  const scans = useScans()
  const snow = useMemo(() => snowMaterial(scans), [scans])
  return (
    <>
      {tiles.map((geometry, i) => (
        <mesh key={i} geometry={geometry} material={snow} receiveShadow raycast={() => null} />
      ))}
    </>
  )
}

/** Side of the square the height map covers, in metres */
export const LAND_MAP_SIZE = 280

/** Heights as a texture, so the water knows how deep it is */
export function landTexture(): THREE.DataTexture {
  const n = 256
  const data = new Float32Array(n * n)
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) data[j * n + i] = groundAt(((i + 0.5) / n - 0.5) * LAND_MAP_SIZE, ((j + 0.5) / n - 0.5) * LAND_MAP_SIZE)
  const half = new Uint16Array(data.length).map((_, i) => THREE.DataUtils.toHalfFloat(data[i]))
  const texture = new THREE.DataTexture(half, n, n, THREE.RedFormat, THREE.HalfFloatType)
  texture.minFilter = texture.magFilter = THREE.LinearFilter
  texture.needsUpdate = true
  return texture
}

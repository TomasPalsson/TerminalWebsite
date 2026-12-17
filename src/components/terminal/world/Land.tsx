'use client'

import React, { useMemo } from 'react'
import * as THREE from 'three'
import { WIDE_NOISE } from '../skyShaders'
import { SCAN_PARS, useScans, type Scans } from './scans'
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

const SNOW_PARS = /* glsl */ `
  varying vec3 vPlace;
  uniform float uTime;
  uniform vec3 uAuroraTint;
  uniform sampler2D uScanSnow, uScanRock;
  ${WIDE_NOISE}
  ${SCAN_PARS}
  float drift(vec2 p) {
    // Wind ripples, long across the wind and short along it, over softer hummocks
    vec2 q = p + 0.8 * vec2(noise(p * 0.5), noise(p * 0.5 + 9.0));
    return noise(vec2(q.x * 0.9, q.y * 3.2)) * 0.55 + noise(p * 0.55) * 1.6 + noise(p * 7.0) * 0.10 * smoothstep(0.2, 0.8, noise(p * 0.3 + 4.0));
  }
`

/** Snow: rippled by wind, blue in the shade, glittering as you move, and bare rock where it is too steep to lie */
export function snowMaterial(scans: Scans): THREE.MeshStandardMaterial {
  const material = new THREE.MeshStandardMaterial({ color: '#dfe9f5', roughness: 0.82, envMapIntensity: 0.35 })
  material.onBeforeCompile = (shader) => {
    shader.uniforms.uTime = worldUniforms.uTime
    shader.uniforms.uScanSnow = { value: scans.snow }
    shader.uniforms.uScanRock = { value: scans.rock }
    shader.uniforms.uAuroraTint = worldUniforms.uAuroraTint
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vPlace;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvPlace = (modelMatrix * vec4(position, 1.0)).xyz;')
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>\n${SNOW_PARS}`)
      .replace(
        '#include <normal_fragment_maps>',
        /* glsl */ `
        float away = length(vViewPosition);
        float near = 1.0 / (1.0 + away * 0.06);
        vec3 worldN = inverseTransformDirection(normal, viewMatrix);
        // Strata show through in bands where the snow cannot hold
        float strata = noise(vec2(vPlace.y * 1.1 + noise(vPlace.xz * 0.2) * 3.0, dot(vPlace.xz, vec2(0.09)))) - 0.5;
        float rock = smoothstep(0.76, 0.60, worldN.y + strata * 0.26 + (noise(vPlace.xz * 0.9) - 0.5) * 0.12 * near);
        float shore = smoothstep(-4.7, -5.25, vPlace.y + (noise(vPlace.xz * 0.8) - 0.5) * 0.5);
        rock = max(rock, shore * 0.9);
        float here = drift(vPlace.xz);
        vec2 slope = vec2(drift(vPlace.xz + vec2(0.06, 0.0)) - here, drift(vPlace.xz + vec2(0.0, 0.06)) - here) / 0.06;
        worldN = normalize(worldN + vec3(-slope.x, 0.0, -slope.y) * 0.24 * near * (1.0 + rock * 1.5));
        vec3 pdx = dFdx(vPlace), pdy = dFdy(vPlace);
        vec3 side = scanSides(worldN);
        // Two sizes laid over each other, turned, so neither shows where it repeats
        vec3 turned = vec3(vPlace.x * 0.80 - vPlace.z * 0.60, vPlace.y, vPlace.x * 0.60 + vPlace.z * 0.80);
        vec3 tdx = dFdx(turned), tdy = dFdy(turned);
        vec4 crust = scanFrom(uScanSnow, vPlace / 1.7, side, pdx / 1.7, pdy / 1.7) * 0.6 + scanFrom(uScanSnow, turned / 6.1, side, tdx / 6.1, tdy / 6.1) * 0.7;
        vec4 crag = vec4(0.0);
        if (rock > 0.02) crag = scanFrom(uScanRock, vPlace / 2.6, side, pdx / 2.6, pdy / 2.6) * 0.8 + scanFrom(uScanRock, turned / 11.0, side, tdx / 11.0, tdy / 11.0) * 1.2;
        worldN = normalize(worldN + crust.xyz * (1.0 - rock) * 0.55 * near + crag.xyz * rock * mix(0.6, 1.2, near));
        normal = normalize((viewMatrix * vec4(worldN, 0.0)).xyz);
        vec3 stone = mix(vec3(0.030, 0.032, 0.038), vec3(0.075, 0.072, 0.074), noise(vPlace.xz * 3.0 + vPlace.y * 2.0)) * max(0.25, 1.0 + crag.w * 0.9);
        diffuseColor.rgb *= 1.0 + crust.w * 0.05;
        diffuseColor.rgb = mix(diffuseColor.rgb * (0.90 + 0.10 * smoothstep(0.6, 1.9, here)), stone, rock);
        roughnessFactor = mix(roughnessFactor, 0.55, rock);
        `
      )
      .replace(
        '#include <lights_fragment_end>',
        /* glsl */ `#include <lights_fragment_end>
        // Light from the curtains overhead, and a little of it gone blue inside the snow
        reflectedLight.indirectDiffuse += diffuseColor.rgb * uAuroraTint * (0.35 + 0.65 * worldN.y) * 0.085;
        // Single crystals that happen to face you
        vec2 grid = vPlace.xz * 46.0;
        vec2 cell = floor(grid);
        float chance = hash21(cell);
        vec3 eye = normalize(cameraPosition - vPlace);
        float facing = fract(chance * 57.0 + dot(eye.xz, vec2(hash21(cell + 3.0), hash21(cell + 8.0))) * 9.0 + eye.y * 5.0);
        float glint = step(0.965, chance) * smoothstep(0.90, 1.0, facing) * smoothstep(0.5, 0.1, length(fract(grid) - 0.5));
        reflectedLight.directSpecular += vec3(0.75, 0.95, 1.0) * glint * (1.0 - rock) * smoothstep(16.0, 2.0, away) * 1.5;`
      )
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

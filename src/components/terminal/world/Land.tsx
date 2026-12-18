'use client'

import React, { useEffect, useMemo } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import { GroundCover } from './GroundCover'
import { heathPicture } from './heath'
import { LAND_LIGHT, LAND_PARS, LAND_SURFACE } from './landShader'
import { BLOCK_FROM, LIGHT_FROM, TILE_SPAN, landBlocks, offSquare, type Block } from './landTiles'
import { useScans, type Scans } from './scans'
import { snowTile } from './snowTile'
import { groundAt } from './terrain'
import { worldUniforms } from './worldUniforms'

/** Where the walker stands before anybody has taken a step: by the cabin door */
const START = [-1.35, 6.5]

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
      uHeath: { value: heathPicture() },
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

/** The walker may go this far before the tiles are looked over again; each is swapped a little later than it might be, and back a little sooner */
const STRIDE = 2

/** Which of its shapes every tile is drawn in for a walker at (x, z): once a metre or two, nothing made */
function chooseShapes(blocks: Block[], drawn: Drawn[], x: number, z: number) {
  blocks.forEach((block, b) => {
    const { whole, tiles } = drawn[b]
    const far = offSquare(x, z, block.x, block.z, 2 * TILE_SPAN) > BLOCK_FROM + (whole.visible ? 0 : STRIDE)
    whole.visible = far
    block.tiles.forEach((tile, t) => {
      const mesh = tiles[t]
      mesh.visible = !far
      const light = offSquare(x, z, tile.x, tile.z, TILE_SPAN) > LIGHT_FROM + (mesh.geometry === tile.light ? 0 : STRIDE)
      mesh.geometry = light ? tile.light : tile.full
    })
  })
}

type Drawn = { whole: THREE.Mesh; tiles: THREE.Mesh[] }

/** All of the land, in tiles (landTiles.ts), and what grows on it */
export function Terrain() {
  const scans = useScans()
  const snow = useMemo(() => snowMaterial(scans), [scans])
  const land = useMemo(() => {
    const blocks = landBlocks()
    const mesh = (geometry: THREE.BufferGeometry) => {
      const made = new THREE.Mesh(geometry, snow)
      made.receiveShadow = true
      made.raycast = () => null
      return made
    }
    const drawn = blocks.map((block): Drawn => ({ whole: mesh(block.far), tiles: block.tiles.map((tile) => mesh(tile.full)) }))
    chooseShapes(blocks, drawn, START[0], START[1])
    return { blocks, drawn, at: new THREE.Vector2(START[0], START[1]) }
  }, [snow])
  // Shapes not on a mesh just now are not on the stage for strike.ts to find
  useEffect(() => () => land.blocks.forEach((block) => [block.far, ...block.tiles.flatMap((tile) => [tile.full, tile.light])].forEach((g) => g.dispose())), [land])
  useFrame(({ camera }) => {
    if (Math.hypot(camera.position.x - land.at.x, camera.position.z - land.at.y) < STRIDE) return
    land.at.set(camera.position.x, camera.position.z)
    chooseShapes(land.blocks, land.drawn, camera.position.x, camera.position.z)
  })
  return (
    <>
      {land.drawn.flatMap(({ whole, tiles }) => [whole, ...tiles]).map((mesh) => (
        <primitive key={mesh.uuid} object={mesh} />
      ))}
      <GroundCover />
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

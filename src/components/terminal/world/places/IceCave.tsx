'use client'

import React, { useEffect, useLayoutEffect, useMemo, useRef } from 'react'
import { useGLTF } from '@react-three/drei'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import { mergeParts } from '../../room/geometry'
import { Touchable } from '../../touch/Touchable'
import type { Touch } from '../../touch/touches'
import { useSolids } from '../colliders'
import { worldUniforms } from '../worldUniforms'
import { useLamp, type Lamp } from '../lamps'
import { columnGeometry, columnMatrices, snowCapGeometry } from './iceCaveColumns'
import { crystalGeometry } from './iceCaveCrystals'
import { iceGeometry } from './iceCaveFall'
import { BACK, CRYSTALS, CZ, DROPS, FLOOR, HALF, LAMP_AT, MOUTH, SOLIDS, layoutColumns } from './iceCaveLayout'
import { POINT_SCALE, basaltMaterial, crystalMaterial, hallMaterial, iceMaterial, rockMaterial, snowMaterial, sparkMaterial } from './iceCaveMaterials'
import { rockParts } from './iceCaveRock'
import { dropSound } from './iceCaveSound'
import { strike } from './iceCaveState'
import { sparkGeometry } from './iceCaveSpark'
import { vaultGeometry } from './iceCaveVault'

type Vec3 = [number, number, number]

/** Five single crystals from Vergil190202's CrystalPack (CC-BY), baked by scripts/bake-crystals.mjs */
const CRYSTAL_MODEL = '/models/crystals.glb'

/** What can be touched: each crystal rings its own note */
const TOUCHES: Touch[] = CRYSTALS.map((c, i) => ({ label: `${c.name} crystal · make it ring`, act: () => strike(i) }))
const HITS = CRYSTALS.map((c) => ({ at: [c.x, FLOOR + c.h * 0.5, c.z] as Vec3, size: [c.r * 2.2, c.h, c.r * 2.2] as Vec3 }))

const LAMP: Lamp = {
  at: LAMP_AT,
  color: '#ff9a48',
  intensity: 4.5,
  distance: 10,
  level: () => 0.9 + 0.1 * Math.sin(performance.now() * 0.009) * Math.sin(performance.now() * 0.0041),
}

/** The wall of basalt organ pipes, snow lying on their broken tops */
function Basalt() {
  const { pipeGeo, capGeo, pipeMat, capMat, columns, matrices } = useMemo(() => {
    const columns = layoutColumns()
    return { pipeGeo: columnGeometry(), capGeo: snowCapGeometry(), pipeMat: basaltMaterial(), capMat: snowMaterial(), columns, matrices: columnMatrices(columns) }
  }, [])
  useEffect(() => () => [pipeGeo, capGeo, pipeMat, capMat].forEach((d) => d.dispose()), [pipeGeo, capGeo, pipeMat, capMat])
  const pipes = useRef<THREE.InstancedMesh>(null)
  const caps = useRef<THREE.InstancedMesh>(null)
  useLayoutEffect(() => {
    const colour = new THREE.Color()
    columns.forEach((c, i) => {
      pipes.current?.setMatrixAt(i, matrices.pipes[i])
      caps.current?.setMatrixAt(i, matrices.caps[i])
      const v = 0.16 + 0.12 * c.tint
      pipes.current?.setColorAt(i, colour.setRGB(v * 0.92, v, v * 1.12))
    })
    ;[pipes.current, caps.current].forEach((m) => m && (m.instanceMatrix.needsUpdate = true))
    if (pipes.current?.instanceColor) pipes.current.instanceColor.needsUpdate = true
  }, [columns, matrices])
  return (
    <>
      <instancedMesh ref={pipes} args={[pipeGeo, pipeMat, columns.length]} receiveShadow frustumCulled={false} />
      <instancedMesh ref={caps} args={[capGeo, capMat, columns.length]} receiveShadow frustumCulled={false} />
    </>
  )
}

/** The hall, the frozen fall, the pool, the small stones and the crystals: each one draw call */
function Hall() {
  const { scene } = useGLTF(CRYSTAL_MODEL, false)
  const parts = useMemo(() => {
    const cuts = [0, 1, 2, 3, 4].map((i) => scene.getObjectByName(`c${i}`) as THREE.Mesh)
    const skin = cuts[0].material as THREE.MeshStandardMaterial
    return {
      vault: vaultGeometry(), hall: hallMaterial(),
      ice: iceGeometry(), iceMat: iceMaterial(),
      rock: mergeParts(rockParts()), rockMat: rockMaterial(),
      crystals: crystalGeometry(cuts.map((c) => c.geometry)), crystalMat: crystalMaterial(skin.map, skin.normalMap),
    }
  }, [scene])
  useEffect(() => () => Object.values(parts).forEach((d) => d.dispose()), [parts])
  return (
    <>
      <mesh geometry={parts.vault} material={parts.hall} frustumCulled={false} />
      <mesh geometry={parts.ice} material={parts.iceMat} frustumCulled={false} />
      <mesh geometry={parts.rock} material={parts.rockMat} />
      <mesh geometry={parts.crystals} material={parts.crystalMat} />
    </>
  )
}

const inside = (p: THREE.Vector3) => p.x > MOUTH - 0.5 && p.x < BACK && Math.abs(p.z - CZ) < HALF + 0.3

/** Drops, the lamp's flame and drifting ice dust; and the plink of each drop, only heard from inside */
function Sparks() {
  const { geometry, material } = useMemo(() => ({ geometry: sparkGeometry(), material: sparkMaterial() }), [])
  useEffect(() => () => [geometry, material].forEach((d) => d.dispose()), [geometry, material])
  const cycles = useRef<Float64Array | null>(null)
  useFrame(({ camera, size }) => {
    const cam = camera as THREE.PerspectiveCamera
    POINT_SCALE.value = size.height / (2 * Math.tan((cam.fov * Math.PI) / 360))
    const now = worldUniforms.uTime.value
    const last = (cycles.current ??= new Float64Array(DROPS.length).fill(-1))
    const near = inside(camera.position)
    for (let i = 0; i < DROPS.length; i++) {
      const cycle = Math.floor((now + DROPS[i].offset) / DROPS[i].period)
      if (near && last[i] >= 0 && cycle !== last[i]) dropSound()
      last[i] = cycle
    }
  })
  return <points geometry={geometry} material={material} frustumCulled={false} />
}

/** An ice cave and a frozen waterfall in a wall of basalt, at the foot of the hill to the east */
export function IceCave() {
  useSolids(SOLIDS)
  useLamp(LAMP)
  return (
    <>
      <Basalt />
      <Hall />
      <Sparks />
      {CRYSTALS.map((c, i) => (
        <Touchable key={c.name} touch={TOUCHES[i]} at={HITS[i].at} size={HITS[i].size} />
      ))}
    </>
  )
}


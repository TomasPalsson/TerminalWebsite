'use client'

import React, { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import { Touchable } from '../../touch/Touchable'
import type { Touch } from '../../touch/touches'
import { useSolids } from '../colliders'
import { useCreature } from '../creatures/models'
import { useScans } from '../scans'
import { sceneStore, useSceneStore } from '../../sceneStore'
import { spared } from '../creatures/thrift'
import { worldUniforms } from '../worldUniforms'
import { useLamp, type Lamp } from '../lamps'
import { columnGeometry, columnMatrices, snowCapGeometry } from './iceCaveColumns'
import { crystalGeometry } from './iceCaveCrystals'
import { iceGeometry } from './iceCaveFall'
import { BACK, CRYSTALS, CZ, DROPS, FLOOR, HALF, LAMP_AT, MOUTH, SOLIDS, layoutColumns } from './iceCaveLayout'
import { POINT_SCALE, basaltMaterial, crystalMaterial, hallMaterial, iceMaterial, rockMaterial, snowMaterial, sparkMaterial } from './iceCaveMaterials'
import { floorParts, mouthParts } from './iceCaveRock'
import { dropSound } from './iceCaveSound'
import { strike } from './iceCaveState'
import { sparkGeometry } from './iceCaveSpark'
import { vaultGeometry } from './iceCaveVault'
import { mergeKinds, rockPictures } from './stoneSurface'
import { unitShapes } from './woodStones'

type Vec3 = [number, number, number]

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

/** How far from the mouth the snow on the pipes is still drawn in full, and what lies on the floor inside at all */
const NEAR = { full: 46, spared: 26 }
/** Seen from further off than this and then from nearer than that, so that a walker on the line does not flick it */
const SLACK = 3
const MOUTH_AT = new THREE.Vector2(MOUTH, CZ)

/** Whether the walker is far from the mouth, for this tier; `was` is what was answered last */
export function farFrom(x: number, z: number, spared: boolean, was: boolean): boolean {
  const reach = spared ? NEAR.spared : NEAR.full
  return Math.hypot(x - MOUTH_AT.x, z - MOUTH_AT.y) > reach + (was ? -SLACK : SLACK)
}

/** The wall of basalt organ pipes, snow lying on their broken tops */
function Basalt({ far }: { far: boolean }) {
  const scans = useScans()
  const { pipeGeo, capGeo, capFar, pipeMat, capMat, columns, matrices } = useMemo(() => {
    const columns = layoutColumns()
    return { pipeGeo: columnGeometry(), capGeo: snowCapGeometry(), capFar: snowCapGeometry(true), pipeMat: basaltMaterial(scans), capMat: snowMaterial(), columns, matrices: columnMatrices(columns) }
  }, [scans])
  useEffect(() => () => [pipeGeo, capGeo, capFar, pipeMat, capMat].forEach((d) => d.dispose()), [pipeGeo, capGeo, capFar, pipeMat, capMat])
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
    // Only now is it known where the wall stands: what it is culled by is measured again
    ;[pipes.current, caps.current].forEach((m) => {
      if (!m) return
      m.instanceMatrix.needsUpdate = true
      m.computeBoundingSphere()
    })
    if (pipes.current?.instanceColor) pipes.current.instanceColor.needsUpdate = true
  }, [columns, matrices])
  return (
    <>
      <instancedMesh ref={pipes} args={[pipeGeo, pipeMat, columns.length]} receiveShadow />
      <instancedMesh ref={caps} args={[undefined, capMat, columns.length]} geometry={far ? capFar : capGeo} receiveShadow />
    </>
  )
}

/** The hall, the frozen fall, the pool, the small stones and the crystals: each one draw call */
function Hall({ far }: { far: boolean }) {
  const scans = useScans()
  const { scene: rocks } = useCreature('rocks')
  const low = useSceneStore((s) => spared(s.quality))
  const parts = useMemo(
    () => ({
      vault: vaultGeometry(), hall: hallMaterial(scans, low),
      ice: iceGeometry(), iceMat: iceMaterial(),
      rock: mergeKinds(mouthParts(unitShapes(rocks))), floor: mergeKinds(floorParts(unitShapes(rocks))), rockMat: rockMaterial(scans, rockPictures(rocks).color),
      crystals: crystalGeometry(), crystalMat: crystalMaterial(),
    }),
    [scans, rocks, low]
  )
  useEffect(() => () => Object.values(parts).forEach((d) => d.dispose()), [parts])
  return (
    <>
      <mesh geometry={parts.vault} material={parts.hall} />
      <mesh geometry={parts.ice} material={parts.iceMat} />
      <mesh geometry={parts.rock} material={parts.rockMat} />
      <mesh geometry={parts.floor} material={parts.rockMat} visible={!far} />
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
  const [far, setFar] = useState(true)
  useFrame(({ camera }) => {
    const now = farFrom(camera.position.x, camera.position.z, spared(sceneStore.getState().quality), far)
    if (now !== far) setFar(now)
  })
  return (
    <>
      <Basalt far={far} />
      <Hall far={far} />
      <Sparks />
      {CRYSTALS.map((c, i) => (
        <Touchable key={c.name} touch={TOUCHES[i]} at={HITS[i].at} size={HITS[i].size} />
      ))}
    </>
  )
}


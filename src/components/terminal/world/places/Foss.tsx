'use client'

import React, { useEffect, useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import { useSceneStore } from '../../sceneStore'
import { useSolids } from '../colliders'
import { useCreature } from '../creatures/models'
import { useScans } from '../scans'
import { useNearShadow } from '../shade'
import { iceGeometry, iceMaterial } from './fossIce'
import { LIP, POOL, SOLIDS } from './fossLayout'
import { mistGeometry, mistMaterial, thin } from './fossMist'
import { fossGeometry } from './fossRock'
import { REACH, Voice } from './fossSound'
import { STRUCK, waterGeometry, waterMaterial } from './fossWater'
import { stoneLook } from './stoneLook'
import { rockPictures } from './stoneSurface'
import { unitShapes } from './woodStones'

/** Where the pool leaves its mark on the stones: dark and wet, a hand above the water */
const MARK = { y: POOL.y, reach: 0.35, tint: [0.04, 0.045, 0.05] as [number, number, number], rough: 0.25 }
/** From further off than this the cliff is drawn in plain lengths, without its joints and its fallen stone; a thrifty card sooner */
const FINE_TO = { high: 60, medium: 60, low: 38, minimal: 38 } as const
/** The ice and the mist are let go from here: the white of the water is what is seen from further */
const SMALL_TO = 120
const SIDE = new THREE.Vector3()

/** Draws the cliff in full or in plain lengths */
function show(full: THREE.Mesh | null, plain: THREE.Mesh | null, fine: boolean) {
  if (full) full.visible = fine
  if (plain) plain.visible = !fine
}

/** The cliff, its cap and the stones at its foot: one of two shapes by how far off the walker is */
function Rock() {
  const scans = useScans()
  const { scene: rocks } = useCreature('rocks')
  const shapes = useMemo(() => [true, false].map((fine) => fossGeometry(unitShapes(rocks), fine)), [rocks])
  const look = useMemo(() => stoneLook({ scans, rocks: rockPictures(rocks), line: MARK, key: 'foss' }), [scans, rocks])
  const quality = useSceneStore((s) => s.quality)
  const near = useNearShadow<THREE.Mesh>(LIP.x, LIP.z + 4, 14)
  const far = useRef<THREE.Mesh>(null)
  useEffect(
    () => () => {
      shapes.forEach((shape) => shape.dispose())
      look.dispose()
    },
    [shapes, look]
  )
  useSolids(SOLIDS)
  useFrame(({ camera }) => {
    const fine = Math.hypot(camera.position.x - LIP.x, camera.position.z - LIP.z) < FINE_TO[quality]
    show(near.current, far.current, fine)
  })
  return (
    <>
      <mesh ref={near} geometry={shapes[0]} material={look} receiveShadow raycast={() => null} />
      <mesh ref={far} geometry={shapes[1]} material={look} visible={false} raycast={() => null} />
    </>
  )
}

/**
 * Foss: a waterfall off a bench of basalt on the north face of the west hill, half frozen. A brook comes down
 * the hill between iced edges, crosses the bench and drops eight metres from the lip of the cap rock into a pool
 * with a rim of ice, then runs out over a bar of boulders to the sea. Curtains of icicles hang either side of
 * the live water; behind it the columns stand back under the cap, and one can walk through.
 */
export function Foss() {
  const ice = useMemo(() => ({ shape: iceGeometry(), look: iceMaterial() }), [])
  const water = useMemo(() => ({ shape: waterGeometry(), look: waterMaterial() }), [])
  const mist = useMemo(() => ({ cloud: mistGeometry(), look: mistMaterial() }), [])
  const voice = useMemo(() => new Voice(), [])
  const quality = useSceneStore((s) => s.quality)
  const small = useRef<THREE.Group>(null)
  useEffect(
    () => () => {
      for (const thing of [ice.shape, ice.look, water.shape, water.look, mist.cloud, mist.look]) thing.dispose()
      voice.hush()
    },
    [ice, water, mist, voice]
  )
  useEffect(() => thin(mist.cloud, quality), [mist, quality])

  useFrame(({ camera }) => {
    const [dx, dz] = [LIP.x - camera.position.x, LIP.z - camera.position.z]
    const far = Math.hypot(dx, dz)
    if (small.current) small.current.visible = far < SMALL_TO
    if (far > REACH + 5) return
    camera.getWorldDirection(SIDE)
    // To the right of where the walker looks is positive
    voice.hear(far, (dx * -SIDE.z + dz * SIDE.x) / Math.max(far, 0.01))
  })

  return (
    <>
      <Rock />
      <mesh geometry={water.shape} material={water.look} raycast={() => null} />
      <group ref={small}>
        <mesh geometry={ice.shape} material={ice.look} raycast={() => null} />
        <mesh geometry={mist.cloud} material={mist.look} position={[STRUCK.x, STRUCK.y, STRUCK.z]} raycast={() => null} />
      </group>
    </>
  )
}

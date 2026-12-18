'use client'

import React, { useEffect, useMemo } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import { useSceneStore } from '../../sceneStore'
import { useDecks, useSolids } from '../colliders'
import { useCreature } from '../creatures/models'
import { useScans } from '../scans'
import { useNearShadow } from '../shade'
import { iceGeometry, iceMaterial } from './fossIce'
import { DECKS, LIP, POOL, SIGN, SOLIDS } from './fossLayout'
import { FAR, mistGeometry, mistMaterial, thin } from './fossMist'
import { FOSS_FADE, fossGeometry, thinning } from './fossRock'
import { NameSign } from './fossSign'
import { REACH, Voice } from './fossSound'
import { STRUCK, waterGeometry, waterMaterial } from './fossWater'
import { stoneLook } from './stoneLook'
import { rockPictures } from './stoneSurface'
import { unitShapes } from './woodStones'

/** Where the pool leaves its mark on the stones: dark and wet, a hand above the water */
const MARK = { y: POOL.y, reach: 0.35, tint: [0.04, 0.045, 0.05] as [number, number, number], rough: 0.25 }
/** How far off the small things (fallen stone, shingle, the ledge's heads) have thinned out to nothing; a thrifty card sooner. They thin over the ten metres before. */
const FINE_TO = { high: 64, medium: 64, low: 40, minimal: 40 } as const
const SIDE = new THREE.Vector3()

/** The lava, its columns and the stones at its foot: one shape, of which the small things are let go far off */
function Rock() {
  const scans = useScans()
  const { scene: rocks } = useCreature('rocks')
  const shape = useMemo(() => fossGeometry(unitShapes(rocks)), [rocks])
  const look = useMemo(() => thinning(stoneLook({ scans, rocks: rockPictures(rocks), line: MARK, key: 'foss' })), [scans, rocks])
  const quality = useSceneStore((s) => s.quality)
  const mesh = useNearShadow<THREE.Mesh>(LIP.x, LIP.z + 3, 15)
  useEffect(
    () => () => {
      shape.dispose()
      look.dispose()
    },
    [shape, look]
  )
  useSolids(SOLIDS)
  useDecks(DECKS)
  useFrame(({ camera }) => {
    const gone = FINE_TO[quality]
    FOSS_FADE.value.set(gone - 10, gone)
    // Its ball's middle is the nearest the small things can be said to be: past that by its reach, none is left to draw
    const ball = shape.boundingSphere as THREE.Sphere
    const all = camera.position.distanceTo(ball.center) - ball.radius < gone
    shape.setDrawRange(0, all ? Infinity : shape.userData.far)
  })
  return <mesh ref={mesh} geometry={shape} material={look} receiveShadow raycast={() => null} />
}

/**
 * Foss: a waterfall on the north face of the west hill, half frozen, after Svartifoss. A brook wanders down the
 * hill between banks of snow, crosses a shoulder of lava and drops eight metres from the lip of its cap rock into
 * a horseshoe of hanging basalt columns, into a pool with a rim of ice, and runs out over shingle to the sea.
 * Organ pipes of blue ice hang either side of the live water and a mound of rime has grown beside the plunge.
 * Behind the water a ledge of broken column heads leads through from one side to the other.
 */
export function Foss() {
  const ice = useMemo(() => ({ shape: iceGeometry(), look: iceMaterial() }), [])
  const water = useMemo(() => ({ shape: waterGeometry(), look: waterMaterial() }), [])
  const mist = useMemo(() => ({ cloud: mistGeometry(), look: mistMaterial() }), [])
  const voice = useMemo(() => new Voice(), [])
  const quality = useSceneStore((s) => s.quality)
  const puffs = React.useRef<THREE.Mesh>(null)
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
    // The mist has thinned to nothing by then (its shader's doing), so nothing is seen to go
    if (puffs.current) puffs.current.visible = far < FAR.to + 12
    if (far > REACH + 5) return
    camera.getWorldDirection(SIDE)
    // To the right of where the walker looks is positive
    voice.hear(far, (dx * -SIDE.z + dz * SIDE.x) / Math.max(far, 0.01))
  })

  return (
    <>
      <Rock />
      <mesh geometry={ice.shape} material={ice.look} raycast={() => null} />
      <mesh geometry={water.shape} material={water.look} renderOrder={1} raycast={() => null} />
      <mesh ref={puffs} geometry={mist.cloud} material={mist.look} position={[STRUCK.x, STRUCK.y, STRUCK.z]} renderOrder={2} raycast={() => null} />
      <NameSign name="Foss" at={SIGN} toward={LIP} />
    </>
  )
}

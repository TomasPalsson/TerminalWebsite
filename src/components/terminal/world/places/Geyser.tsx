'use client'

import React, { useEffect, useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import { useSceneStore } from '../../sceneStore'
import { useSolids } from '../colliders'
import { useCreature } from '../creatures/models'
import { useScans } from '../scans'
import { useNearShadow } from '../shade'
import { worldUniforms } from '../worldUniforms'
import { NameSign } from './fossSign'
import { REACH, drenched, geyserGeometry, type Wet } from './geyserBuild'
import { STANDS, columnGeometry, columnMaterial, shoot } from './geyserColumn'
import { Cycle, domeAt, surfaceAt, wetAt } from './geyserCycle'
import { jetGeometry, jetMaterial, launch, thin, warn } from './geyserJet'
import { GROUND, SIGN, SITE, SOLIDS, WATER, widthAt } from './geyserLayout'
import { REACH as HEARD, erupt, simmer, swell } from './geyserSound'
import { poolMaterial, poolSheet, stand } from './geyserWater'
import { stoneLook } from './stoneLook'
import { rockPictures } from './stoneSurface'
import { unitShapes } from './woodStones'

/** The pale crust the water leaves on the bowl where it stands */
const SILICA = { y: WATER, reach: 0.16, tint: [0.56, 0.6, 0.58] as [number, number, number], rough: 0.45 }
/** From further off than this nobody can tell how the pool stands */
const FAR = 150
/** How drenched the last eruption has left the sinter: one geyser, so one uniform, written every frame */
const WET: Wet = { value: 0 }

/** The mound, the posts and the rope: one shape, solid where it matters, throwing a shadow only for somebody near, darkened by `WET` */
function Mound() {
  const scans = useScans()
  const { scene: rocks } = useCreature('rocks')
  const shape = useMemo(() => geyserGeometry(unitShapes(rocks)), [rocks])
  const look = useMemo(() => drenched(stoneLook({ scans, rocks: rockPictures(rocks), line: SILICA, key: 'geyser' }), WET), [scans, rocks])
  const mesh = useNearShadow<THREE.Mesh>(SITE.x, SITE.z, REACH.out, REACH.tall)
  useEffect(
    () => () => {
      shape.dispose()
      look.dispose()
    },
    [shape, look]
  )
  useSolids(SOLIDS)
  return <mesh ref={mesh} geometry={shape} material={look} receiveShadow raycast={() => null} />
}

/**
 * Hver: a geyser on the flat east of the farm, after Strokkur. A low mound of sinter with a steaming blue pool
 * in it, roped off. The pool breathes; every minute or so it starts to spit, heaves, domes into one turquoise
 * bubble and bursts: a jet of water ten to fifteen metres high that tears open at the top and comes down in veils,
 * and steam off it that climbs higher still and leans away on the wind. The sinter is left dark and wet, the runs
 * down the apron steam, and the bowl fills again. One time in three a second, smaller burst follows.
 */
export function Geyser() {
  const pool = useMemo(() => ({ sheet: poolSheet(), ...poolMaterial() }), [])
  const jet = useMemo(() => ({ cloud: jetGeometry(), ...jetMaterial() }), [])
  const column = useMemo(() => ({ shape: columnGeometry(), ...columnMaterial() }), [])
  const cycle = useMemo(() => new Cycle(), [])
  const quality = useSceneStore((s) => s.quality)
  const simmers = useRef(0)
  const shaft = useRef<THREE.Mesh>(null)
  useEffect(
    () => () => {
      for (const thing of [pool.sheet, pool.material, jet.cloud, jet.material, column.shape, column.material]) thing.dispose()
    },
    [pool, jet, column]
  )
  // A graphics card that has to be spared draws fewer puffs, each a little bigger
  useEffect(() => {
    thin(jet.cloud, jet, quality)
  }, [jet, quality])

  useFrame(({ camera }) => {
    const t = worldUniforms.uTime.value
    const seen = cycle.step(t)
    const far = Math.hypot(camera.position.x - SITE.x, camera.position.z - SITE.z)
    if (seen?.kind === 'burst') {
      launch(jet, seen.burst, cycle.count)
      shoot(column, seen.burst)
      if (t - seen.burst.at < 1) erupt(far, seen.burst.power)
    } else if (seen && !cycle.second) swell(far)
    const [since, until] = [t - cycle.last.at, cycle.next.at - t]
    warn(jet, cycle.next.at, cycle.second)
    WET.value = wetAt(since)
    if (shaft.current) shaft.current.visible = since < STANDS
    if (far > FAR) return
    const level = surfaceAt(t, since, until)
    stand(pool.state, level, widthAt(-level), cycle.second ? 0 : domeAt(until))
    if (far > HEARD.simmer || t < simmers.current) return
    simmers.current = t + 2.5 + Math.random() * 4
    simmer(far)
  })

  return (
    <>
      <group position={[SITE.x, GROUND, SITE.z]}>
        <Mound />
        <mesh geometry={pool.sheet} material={pool.material} raycast={() => null} />
        <mesh ref={shaft} geometry={column.shape} material={column.material} visible={false} renderOrder={1} raycast={() => null} />
        <mesh geometry={jet.cloud} material={jet.material} renderOrder={2} raycast={() => null} />
      </group>
      <NameSign name="Goshver" at={SIGN} toward={SITE} />
    </>
  )
}

'use client'

import React, { useEffect, useMemo } from 'react'
import { useFrame } from '@react-three/fiber'
import type * as THREE from 'three'
import { useProfile } from '@/hooks/useProfile'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { Touchable } from '../../touch/Touchable'
import { useDecks, useSolids } from '../colliders'
import { useCreature } from '../creatures/models'
import { lookThroughTelescope } from '../lightHunt'
import { useLamp, type Lamp } from '../lamps'
import { useScans } from '../scans'
import { seat, sitDown } from '../seat'
import { bySize, useNearShadow } from '../shade'
import { PLACES } from '../terrain'
import { fineLook, mergeFine, snowOnFlats } from './fineLook'
import { ChartMesh, turnChart } from './starHillChartMesh'
import { HITS, SEAT, buildStatic } from './starHillLayout'
import { ScopeMesh } from './starHillScopeMesh'
import { toggle } from './starHillShow'
import { layoutSky } from './starHillSky'
import { constellationsOf } from './starHillSkills'
import { SkyLayer } from './starHillSkyLayer'
import { seconds, sky } from './starHillState'
import { Warmth } from './starHillWarm'
import { rockPictures } from './stoneSurface'
import { unitShapes } from './woodStones'

/** How far from the middle of the hill top the wall, the telescope and their shadows go */
const SHADOW_REACH = 6
/** The telescope on its tripod is the tallest thing up here, in metres */
const TALLEST = 1.8
const SHOW = {
  label: 'Telescope · join the stars',
  fx: 'chime',
  act: () => {
    toggle(sky.show, seconds())
    lookThroughTelescope()
  },
} as const
const SIT = {
  label: 'Bench · sit and look up',
  fx: 'thud',
  act: () => {
    sitDown(...SEAT)
    sky.lookUp = true
  },
} as const
const POUR = { label: 'Thermos · pour a cup', fx: 'pour', act: () => void (sky.pouredAt = seconds()) } as const
const SIP = { label: 'Mug · a warm sip', fx: 'sip', act: () => void (sky.pouredAt = seconds() - 4) } as const
const CHART_TOUCH = { label: 'Star chart · turn the wheel', fx: 'page', act: turnChart } as const

const flicker = (seed: number) => () => 0.9 + 0.1 * Math.sin(performance.now() * 0.011 + seed) * Math.sin(performance.now() * 0.0047 + seed * 3)

/** Sitting down turns the head up at the sky once, when the eyes have arrived; looking about stays free */
function SitLook() {
  useFrame(({ camera }) => {
    if (!sky.lookUp) return
    if (!seat.eye) {
      sky.lookUp = false
      return
    }
    if (camera.position.distanceTo(seat.eye) > 0.3) return
    camera.lookAt(camera.position.x - 0.15, camera.position.y + 0.85, camera.position.z + 0.5)
    sky.lookUp = false
  })
  return null
}

/** A place to look at the stars: telescope, deck, bench, a chart, a flask of something hot, and the sky made of skills */
export function StarHill() {
  const { profile } = useProfile()
  const list = useMemo(() => constellationsOf(profile), [profile])
  const layout = useMemo(() => layoutSky(list), [list])
  const scans = useScans()
  const { scene: rocks } = useCreature('rocks')
  const built = useMemo(() => buildStatic(unitShapes(rocks)), [rocks])
  // The mugs, the pencils and the like are drawn apart: only the wall, the deck and the big things throw the moon's shadow
  const geometry = useMemo(() => bySize(mergeGeometries([snowOnFlats(mergeFine(built.wall), 0.85), mergeFine(built.parts)]), [...built.wall, ...built.parts]), [built])
  const looks = useMemo(() => {
    const pictures = rockPictures(rocks)
    return { still: fineLook({ scans, rocks: pictures, key: 'star' }), scope: fineLook({ scans, rocks: pictures, own: true, key: 'star' }) }
  }, [scans, rocks])
  const lamps = useMemo<Lamp[]>(
    () => [
      { at: [built.fires.flames[0][0], built.fires.flames[0][1] + 0.05, built.fires.flames[0][2]], color: '#ffad5c', intensity: 3, distance: 8, level: flicker(0.5) },
      { at: [built.fires.flames[1][0], built.fires.flames[1][1] + 0.05, built.fires.flames[1][2]], color: '#ff9f4d', intensity: 1.7, distance: 5, level: flicker(2.4) },
      { at: [built.fires.flames[2][0], built.fires.flames[2][1] + 0.05, built.fires.flames[2][2]], color: '#ffb066', intensity: 3.4, distance: 9, level: flicker(4.1) },
    ],
    [built]
  )
  useLamp(lamps[0])
  useLamp(lamps[1])
  useLamp(lamps[2])
  useSolids(built.solids)
  const shade = useNearShadow<THREE.Mesh>(PLACES.telescope.x, PLACES.telescope.z, SHADOW_REACH, TALLEST)
  useDecks(built.decks)
  useEffect(() => {
    // A fresh visit starts with the sky quiet
    sky.show.on = false
    sky.picked = -1
    sky.lookUp = false
    return () => [geometry.casting, geometry.small].forEach((g) => g?.dispose())
  }, [geometry])
  return (
    <>
      <mesh ref={shade} geometry={geometry.casting} material={looks.still} castShadow receiveShadow />
      {geometry.small && <mesh geometry={geometry.small} material={looks.still} receiveShadow />}
      <ScopeMesh layout={layout} look={looks.scope} />
      <ChartMesh />
      <Warmth flames={built.fires.flames} mugs={built.fires.mugs} />
      <SkyLayer list={list} layout={layout} />
      <SitLook />
      <Touchable touch={SHOW} at={HITS.scope.at} size={HITS.scope.size} />
      <Touchable touch={SIT} at={HITS.bench.at} size={HITS.bench.size} />
      <Touchable touch={POUR} at={HITS.flask.at} size={HITS.flask.size} />
      <Touchable touch={SIP} at={HITS.mugs.at} size={HITS.mugs.size} />
      <Touchable touch={CHART_TOUCH} at={HITS.chart.at} size={HITS.chart.size} />
    </>
  )
}


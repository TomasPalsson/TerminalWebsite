'use client'

import React, { useEffect, useMemo } from 'react'
import * as THREE from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { mergeParts } from '../../room/geometry'
import { useDecks, useSolids } from '../colliders'
import { meshesOf, useCreature } from '../creatures/models'
import { Touchable } from '../../touch/Touchable'
import { sitDown } from '../seat'
import { bySize, useNearShadow } from '../shade'
import { PierBell } from './pierBell'
import { PierBoat } from './pierBoat'
import { PierAngler } from './pierAngler'
import { boardGrain } from './pierGrain'
import { collarParts, frameGeometry, plankGeometry, postParts } from './pierDeck'
import { BENCH, DECKS, PX, SOLIDS, TOP, Z0, Z1 } from './pierLayout'
import { LINE_KINDS } from './pierLines'
import { PierLights } from './pierLight'
import { boardMaterial, uprightGrain, weathered } from './pierLook'
import { planksPicture, propsGeometry } from './pierModels'
import { benchParts, bollardParts, cargoParts, gallowsParts, lanternPostParts, rodParts, storyParts } from './pierProps'
import { snowSkin } from './pierSnow'
import { movingPieces } from './pierMoving'
import { Strand } from './pierStrand'

/** What holds still and is made in code, in two geometries: the boards, frame and snow, which cast no shadow, and everything standing up, which does unless it is too small */
function useStructure() {
  return useMemo(() => {
    const standing = [...collarParts(), ...postParts(), ...lanternPostParts(), ...benchParts(), ...rodParts(), ...bollardParts(), ...gallowsParts(), ...cargoParts(), ...storyParts()]
    return { ...bySize(mergeParts(standing), standing), floor: mergeGeometries([plankGeometry(), frameGeometry(), snowSkin()]) }
  }, [])
}

/** Metres one copy of the planks' picture covers on what stands up, and how many times a metre the code's shapes repeat a picture */
const GRAIN_SPAN = 1.5
/** How far from the middle of the pier its posts, its gallows and their shadows go */
const SHADOW_REACH = 20
const UV_DENSITY = 4

/** The photographed things (barrel, sea chest, lifebuoy, rusted bollards) and the pictures the woodwork wears */
function useScans() {
  const { scene } = useCreature('pier')
  return useMemo(() => {
    const planks = planksPicture(scene)
    const upright = uprightGrain(planks, GRAIN_SPAN, UV_DENSITY)
    const relief = boardGrain()
    const skin = meshesOf(scene).find((mesh) => mesh.name === 'barrel')?.material as THREE.MeshStandardMaterial
    return {
      props: propsGeometry(scene),
      propSkin: weathered(skin, { tint: [0.64, 0.61, 0.6], snow: 0.5, waterline: -100 }, 'props'),
      boards: boardMaterial(planks, planks, 0.9),
      posts: boardMaterial(upright, relief, 0.9),
      upright,
      relief,
    }
  }, [scene])
}

const BENCH_TOUCH = { label: 'Bench · sit and look at the fjord', act: () => sitDown(BENCH.x, TOP + 1.22, BENCH.z + 0.02), fx: 'thud' as const }
const BENCH_AT: [number, number, number] = [BENCH.x, TOP + 0.55, BENCH.z + 0.08]
const BENCH_SIZE: [number, number, number] = [1.5, 0.95, 0.5]

/** The weathered pier north from the beach: tarred posts, lanterns, a boat on its line, a rod to cast */
export function Pier() {
  const { casting, small, floor } = useStructure()
  const scans = useScans()
  const lines = useMemo(() => new Strand(LINE_KINDS, 14, 5, movingPieces()), [])
  useEffect(() => () => lines.geometry.dispose(), [lines])
  useEffect(
    () => () => {
      casting.dispose()
      small?.dispose()
      floor.dispose()
    },
    [casting, small, floor]
  )
  useEffect(
    () => () => {
      scans.props.dispose()
      scans.upright.dispose()
      scans.relief.dispose()
      for (const material of [scans.propSkin, scans.boards, scans.posts]) material.dispose()
    },
    [scans]
  )
  useDecks(DECKS)
  const shade = useNearShadow<THREE.Mesh>(PX, (Z0 + Z1) / 2, SHADOW_REACH)
  const shadeProps = useNearShadow<THREE.Mesh>(PX, (Z0 + Z1) / 2, SHADOW_REACH)
  useSolids(SOLIDS)
  return (
    <>
      <mesh geometry={floor} material={scans.boards} receiveShadow />
      <mesh ref={shade} geometry={casting} material={scans.posts} castShadow receiveShadow />
      {small && <mesh geometry={small} material={scans.posts} receiveShadow />}
      <mesh ref={shadeProps} geometry={scans.props} material={scans.propSkin} castShadow receiveShadow />
      <mesh geometry={lines.geometry} frustumCulled={false} raycast={() => null}>
        <meshStandardMaterial vertexColors roughness={0.75} />
      </mesh>
      <PierLights />
      <PierBoat lines={lines} />
      <PierBell lines={lines} />
      <PierAngler lines={lines} />
      <Touchable touch={BENCH_TOUCH} at={BENCH_AT} size={BENCH_SIZE} />
    </>
  )
}

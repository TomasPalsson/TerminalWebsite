'use client'

import React, { useEffect, useMemo } from 'react'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { mergeParts } from '../../room/geometry'
import { useDecks, useSolids } from '../colliders'
import { Touchable } from '../../touch/Touchable'
import { sitDown } from '../seat'
import { PierBell } from './pierBell'
import { PierBoat } from './pierBoat'
import { PierAngler } from './pierAngler'
import { boardGrain } from './pierGrain'
import { collarParts, frameParts, plankParts, postParts } from './pierDeck'
import { BENCH, DECKS, SOLIDS, TOP } from './pierLayout'
import { LINE_KINDS } from './pierLines'
import { PierLights } from './pierLight'
import { benchParts, bollardParts, cargoParts, gallowsParts, lanternPostParts, rodParts, storyParts } from './pierProps'
import { snowSkin } from './pierSnow'
import { movingPieces } from './pierMoving'
import { Strand } from './pierStrand'

/** What holds still, in two geometries: the boards, frame and snow, which cast no shadow, and everything standing up, which does */
function useStructure() {
  return useMemo(() => {
    const standing = [...collarParts(), ...postParts(), ...lanternPostParts(), ...benchParts(), ...rodParts(), ...bollardParts(), ...gallowsParts(), ...cargoParts(), ...storyParts()]
    return { standing: mergeParts(standing), floor: mergeGeometries([mergeParts([...plankParts(), ...frameParts()]), snowSkin()]) }
  }, [])
}

const BENCH_TOUCH = { label: 'Bench · sit and look at the fjord', act: () => sitDown(BENCH.x, TOP + 1.22, BENCH.z + 0.02), fx: 'thud' as const }
const BENCH_AT: [number, number, number] = [BENCH.x, TOP + 0.55, BENCH.z + 0.08]
const BENCH_SIZE: [number, number, number] = [1.5, 0.95, 0.5]

/** The weathered pier north from the beach: tarred posts, lanterns, a boat on its line, a rod to cast */
export function Pier() {
  const { standing, floor } = useStructure()
  const bump = useMemo(() => boardGrain(), [])
  const lines = useMemo(() => new Strand(LINE_KINDS, 14, 5, movingPieces()), [])
  useEffect(() => () => lines.geometry.dispose(), [lines])
  useEffect(
    () => () => {
      standing.dispose()
      floor.dispose()
      bump.dispose()
    },
    [standing, floor, bump]
  )
  useDecks(DECKS)
  useSolids(SOLIDS)
  return (
    <>
      <mesh geometry={floor} receiveShadow>
        <meshStandardMaterial vertexColors roughness={0.78} bumpMap={bump} bumpScale={2.2} />
      </mesh>
      <mesh geometry={standing} castShadow receiveShadow>
        <meshStandardMaterial vertexColors roughness={0.78} bumpMap={bump} bumpScale={0.9} />
      </mesh>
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

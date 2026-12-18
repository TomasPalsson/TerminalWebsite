'use client'

import React, { Suspense, useEffect, useMemo } from 'react'
import * as THREE from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { mergeParts } from '../../room/geometry'
import { Touchable } from '../../touch/Touchable'
import type { Touch } from '../../touch/touches'
import { useSolids, type Solid } from '../colliders'
import { useLamp, type Lamp } from '../lamps'
import { worldUniforms } from '../worldUniforms'
import { FarmHay } from './farmHay'
import { FarmSheep } from './farmSheep'
import { fence } from './farmFence'
import { houseFronts } from './farmHouses'
import { FX, FZ, HOUSE, KEEP_OUT, PEN, SPOTS } from './farmLayout'
import { FarmLight } from './farmLight'
import { FarmLights, LANTERN_AT } from './farmLights'
import { at, onFront } from './farmParts'
import { props } from './farmProps'
import { tufts, turfGeometry } from './farmTurf'
import { Flock } from './farmWander'

/** The moon only lights what faces it; this lifts what faces up a little in the sky's blue, in each surface's own colour */
function farmMaterial(): THREE.MeshStandardMaterial {
  const material = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.86 })
  material.onBeforeCompile = (shader) => {
    shader.fragmentShader = shader.fragmentShader.replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n  float skyFacing = max(dot(normal, normalize((viewMatrix * vec4(0.0, 1.0, 0.0, 0.0)).xyz)), 0.0);\n  totalEmissiveRadiance += diffuseColor.rgb * vec3(0.4, 0.55, 0.8) * (0.012 + 0.07 * skyFacing);')
  }
  return material
}

/** Everything that never moves: turf, boards, fences, props, in one geometry; the solids to walk round; what glows */
function buildFarm() {
  const { wood, glowing } = houseFronts()
  const { parts: fenceParts, solids: fenceSolids } = fence()
  const { parts: propParts, solids: propSolids } = props()
  const turf = turfGeometry().toNonIndexed()
  const built = mergeParts([...wood, ...fenceParts, ...propParts, ...tufts(turf)])
  built.deleteAttribute('uv')
  const geometry = mergeGeometries([turf, built])
  const houses: Solid = { x: FX + HOUSE.front + 4.9, z: FZ, w: 9.8, d: 12.9 }
  return { geometry, glowing, solids: [houses, ...fenceSolids, ...propSolids] }
}

const KNOCK_AT = at(SPOTS.knock[0], SPOTS.knock[1], HOUSE.zs[1])
const HAY_AT = at(3.1, 0.45, 6.0)
const SIZES = { door: [0.3, 1.8, 1.0], lantern: [0.3, 0.45, 0.3], hay: [1.9, 0.9, 1.2] } satisfies Record<string, [number, number, number]>

/** A turf farm under the aurora: three houses, a fold of driftwood fences, and a flock inside */
export function Farm() {
  const built = useMemo(() => buildFarm(), [])
  const material = useMemo(() => farmMaterial(), [])
  useEffect(() => () => material.dispose(), [material])
  const flock = useMemo(() => new Flock(PEN, 8, 7, KEEP_OUT), [])
  const light = useMemo(() => new FarmLight(), [])
  useSolids(built.solids)
  const lanternLamp = useMemo<Lamp>(() => ({ at: LANTERN_AT, color: '#ffad5c', intensity: 3.4, distance: 10, level: light.level }), [light])
  const windowLamp = useMemo<Lamp>(() => ({ at: onFront(0, -1.15, 1.25, 0.9), color: '#ffb468', intensity: 1.5, distance: 6, level: () => 0.85 + light.stir.value }), [light])
  useLamp(lanternLamp)
  useLamp(windowLamp)
  const touches = useMemo(
    (): Record<'knock' | 'lantern' | 'hay', Touch> => ({
      knock: { label: 'Farm door · knock', fx: 'knock', act: () => light.knock(worldUniforms.uTime.value) },
      lantern: { label: 'Lantern · light or put out', fx: 'click', act: () => light.toggle() },
      hay: { label: 'Hay · scatter some in the fold', fx: 'leaves', act: () => flock.scatterHay() },
    }),
    [light, flock]
  )
  return (
    <>
      <mesh geometry={built.geometry} material={material} castShadow receiveShadow />
      <FarmLights items={built.glowing} light={light} />
      <Suspense fallback={null}>
        <FarmSheep flock={flock} />
      </Suspense>
      <FarmHay flock={flock} />
      <Touchable touch={touches.knock} at={KNOCK_AT} size={SIZES.door} />
      <Touchable touch={touches.lantern} at={LANTERN_AT} size={SIZES.lantern} />
      <Touchable touch={touches.hay} at={HAY_AT} size={SIZES.hay} />
    </>
  )
}

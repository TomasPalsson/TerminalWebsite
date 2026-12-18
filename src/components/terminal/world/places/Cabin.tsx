'use client'

import React, { useEffect, useMemo } from 'react'
import * as THREE from 'three'
import { mergeParts, type Part } from '../../room/geometry'
import { takeDoor } from '../place'
import { sitDown } from '../seat'
import { useSolids, type Solid } from '../colliders'
import { useCreature } from '../creatures/models'
import { useScans } from '../scans'
import { Touchable } from '../../touch/Touchable'
import type { Touch } from '../../touch/touches'
import { doorParts, DOOR_CENTRE } from './cabinDoor'
import { DOOR, X_OUT, Z_MID, Z_NORTH, Z_SOUTH } from './cabinDims'
import { pillow } from './cabinGeo'
import { CabinGlow } from './CabinGlow'
import { snowCoat, timberMaterial } from './cabinMaterials'
import { hatchetAt } from './cabinWoodpile'
import { dressedWith, propPictures, scannedProp, sleek } from './dressLook'
import { BENCH, SNOW, propKit } from './cabinProps'
import { chimneyParts, chimneySnow, icicleParts, roofParts, roofSnow } from './cabinRoof'
import { cordParts } from './cabinBulbs'
import { shadowCaster } from './cabinShadow'
import { wallParts } from './cabinWalls'

const SOLIDS: Solid[] = [
  { x: 0, z: Z_MID, w: 2 * X_OUT + 0.1, d: Z_SOUTH - Z_NORTH + 0.1 },
  { x: BENCH.x, z: BENCH.z, w: BENCH.w, d: BENCH.d },
  { x: 2.84, z: Z_SOUTH + 0.28, w: 1.2, d: 0.62 },
  { x: 3.05, z: 6.68, r: 0.2 },
  { x: -2.3, z: Z_SOUTH + 0.88, r: 0.07 },
  { x: -0.4, z: Z_SOUTH + 0.88, r: 0.07 },
  { x: -2.2, z: 6.0, r: 0.17 },
]

const KNOCK: Touch = { label: 'Door · go inside', fx: 'knock', act: takeDoor }
const SIT: Touch = { label: 'Bench · sit a while', act: () => sitDown(BENCH.x, -0.1, BENCH.z + 0.05) }

/** Snow on the window's sill, and the sill's own pile of it at the corners */
const sillSnow = (): Part => ({ shape: pillow(4.5, 0.24, 0.1, 61, 3, 14), color: SNOW, at: [0, -0.29, Z_NORTH - 0.1] })

/** The shell of the room people have just stepped out of: black timber, a steel roof under snow, a lit window */
export function Cabin() {
  const scans = useScans()
  const { scene: camp } = useCreature('camp')
  const built = useMemo(() => {
    const kit = propKit()
    const timber = dressedWith([...wallParts(), ...doorParts(), ...roofParts(), ...chimneyParts(), ...kit.timber, ...sleek(cordParts()), ...icicleParts()], [scannedProp(camp, 'hatchet', hatchetAt())])
    const snow = mergeParts([{ shape: roofSnow(), color: SNOW }, ...chimneySnow(), ...kit.snow, sillSnow()])
    // Invisible stand-in that casts the moon's shadow, so the timber's many triangles are not drawn twice
    const caster = new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false, side: THREE.DoubleSide })
    return { timber, snow, caster, shadow: shadowCaster(), wood: timberMaterial({ scans, props: propPictures(camp) }), coat: snowCoat() }
  }, [scans, camp])
  useEffect(() => () => Object.values(built).forEach((r) => r.dispose()), [built])
  useSolids(SOLIDS)
  return (
    <>
      <mesh geometry={built.timber} material={built.wood} receiveShadow raycast={() => null} />
      <mesh geometry={built.shadow} material={built.caster} castShadow raycast={() => null} />
      <mesh geometry={built.snow} material={built.coat} receiveShadow raycast={() => null} />
      <Touchable touch={KNOCK} at={DOOR_CENTRE} size={[DOOR.w + 0.1, DOOR.h, 0.2]} />
      <Touchable touch={SIT} at={[BENCH.x, -0.6, BENCH.z]} size={[BENCH.w, 0.3, BENCH.d]} />
      <CabinGlow />
    </>
  )
}


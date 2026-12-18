'use client'

import React, { useEffect, useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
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
import { bySide, inView, lookFrom, type View } from './cabinSides'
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

/** Everything dark as one geometry and everything white as another, each as a view for every side of the house (cabinSides.ts) */
function shapes(camp: THREE.Object3D) {
  const kit = propKit()
  const dark = [...wallParts(), ...doorParts(), ...roofParts(), ...chimneyParts(), ...kit.timber, ...sleek(cordParts()), ...icicleParts()]
  const white: Part[] = [{ shape: roofSnow(), color: SNOW }, ...chimneySnow(), ...kit.snow, sillSnow()]
  const [timber, snow] = [dressedWith(dark, [scannedProp(camp, 'hatchet', hatchetAt())]), mergeParts(white)]
  return { timber, snow, timberSides: Object.values(bySide(timber)), snowSides: Object.values(bySide(snow)) }
}

/** One side of the house, drawn while any of it is in the picture */
function Sides({ views, material }: { views: View[]; material: THREE.Material }) {
  const drawn = useRef<(THREE.Mesh | null)[]>([])
  useFrame(({ camera }) => {
    lookFrom(camera)
    views.forEach(({ box }, i) => {
      const mesh = drawn.current[i]
      if (mesh) mesh.visible = inView(box)
    })
  })
  return (
    <>
      {views.map(({ shape }, i) => (
        <mesh
          key={i}
          ref={(mesh) => {
            drawn.current[i] = mesh
          }}
          geometry={shape}
          material={material}
          frustumCulled={false}
          receiveShadow
          raycast={() => null}
        />
      ))}
    </>
  )
}

/** The shell of the room people have just stepped out of: black timber, a steel roof under snow, a lit window */
export function Cabin() {
  const scans = useScans()
  const { scene: camp } = useCreature('camp')
  const built = useMemo(() => {
    // Invisible stand-in that casts the moon's shadow, so the timber's many triangles are not drawn twice
    const caster = new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false, side: THREE.DoubleSide })
    return { ...shapes(camp), caster, shadow: shadowCaster(), wood: timberMaterial({ scans, props: propPictures(camp) }), coat: snowCoat() }
  }, [scans, camp])
  useEffect(() => () => [built.timber, built.snow, built.caster, built.shadow, built.wood, built.coat, ...[...built.timberSides, ...built.snowSides].map((view) => view.shape)].forEach((r) => r.dispose()), [built])
  useSolids(SOLIDS)
  return (
    <>
      <Sides views={built.timberSides} material={built.wood} />
      <mesh geometry={built.shadow} material={built.caster} castShadow raycast={() => null} />
      <Sides views={built.snowSides} material={built.coat} />
      <Touchable touch={KNOCK} at={DOOR_CENTRE} size={[DOOR.w + 0.1, DOOR.h, 0.2]} />
      <Touchable touch={SIT} at={[BENCH.x, -0.6, BENCH.z]} size={[BENCH.w, 0.3, BENCH.d]} />
      <CabinGlow />
    </>
  )
}

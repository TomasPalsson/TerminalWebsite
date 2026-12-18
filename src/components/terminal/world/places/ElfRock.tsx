'use client'

import React, { useEffect, useMemo, useRef, useState } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import type { Quality } from '../../quality'
import { sceneStore } from '../../sceneStore'
import { useSolids, type Solid } from '../colliders'
import { useCreature } from '../creatures/models'
import { useLamp, type Lamp } from '../lamps'
import { useScans } from '../scans'
import { PLACES, levelOf } from '../terrain'
import { WINDOWS } from './elfRockBehaviour'
import { buildElfRock, cornersOfSize, type Rock } from './elfRockBuild'
import { giftGeometries } from './elfRockGifts'
import { live, resetLife, useLife } from './elfRockLife'
import { glowMaterial, levels, setFlow, spriteMaterial } from './elfRockMagic'
import { ROCK_SHARE, elfRockLook } from './elfRockLook'
import { fernMaterial, frostMaterial, villageMaterial } from './elfRockShaders'
import { TRUNKS } from './elfRockTrees'
import { ElfRockTouch } from './elfRockTouch'
import { rockPictures } from './stoneSurface'
import { unitShapes } from './woodStones'

const { x: X, z: Z } = PLACES.elfrock
const Y0 = levelOf('elfrock')
/** The village faces the way in, from the wood to the north-west */
const YAW = -Math.PI * 0.75
const [COS, SIN] = [Math.cos(YAW), Math.sin(YAW)]
const toWorld = (x: number, y: number, z: number): [number, number, number] => [X + x * COS + z * SIN, Y0 + y, Z - x * SIN + z * COS]

/** Footprint of the boulder and the three birches, in world space, for the walker to go round */
const SOLIDS: Solid[] = [
  ...([[0, -0.3, 1.3], [-1.45, 0.1, 0.9], [1.45, 0.1, 0.95], [-0.1, 0.8, 0.85], [0, -1.2, 0.9]] as [number, number, number][]).map(([x, z, r]): Solid => {
    const [wx, , wz] = toWorld(x, 0, z)
    return { x: wx, z: wz, r }
  }),
  ...TRUNKS.map(([x, z]): Solid => {
    const [wx, , wz] = toWorld(x, 0, z)
    return { x: wx, z: wz, r: 0.18 }
  }),
]

/** The honey light of the windows: as many of them as are lit */
const WINDOW_LAMP: Lamp = {
  at: toWorld(0, 0.7, 1.6),
  color: '#ffb35c',
  intensity: 0.55,
  distance: 5,
  level: () => {
    let sum = 0
    for (let w = 0; w < WINDOWS; w++) sum += levels[1 + w]
    return 0.15 + (sum / WINDOWS) * 0.85
  },
}

const STONE = new THREE.Vector3(0, 0.08, 2.55)

/**
 * From this far off the rock is drawn in its lighter skin, the ferns without their glaze of frost, and the village
 * without whatever is under two pixels across on a large screen from where the walker stands (the further, the more
 * is left out). Over the last metres before that the two skins are drawn together and share the pixels out
 * (`ROCK_SHARE`), so the one thins out as the other fills in. On `minimal` that is from 30 m, so that the edge of the
 * wood, which looks at the rock from 32 m, does without the finer skin's triangles.
 */
const FAR: Record<Quality, number> = { high: 60, medium: 60, low: 60, minimal: 30 }
const OVER = 8
/** Two pixels of a screen 1080 high, as a share of the distance */
const TWO_PIXELS = 0.0014

type Looks = { look: THREE.Material; lookFar: THREE.Material; frost: THREE.Material }

/** The rock and the frost on the ferns, which are what changes with the distance */
function RockAndFrost({ built, look, lookFar, frost: glaze }: { built: Rock } & Looks) {
  const rock = useRef<THREE.Mesh>(null)
  const rockFar = useRef<THREE.Mesh>(null)
  const frost = useRef<THREE.Mesh>(null)
  useFrame(({ camera }) => {
    const away = Math.hypot(camera.position.x - X, camera.position.z - Z)
    const far = FAR[sceneStore.getState().quality]
    const near = 1 - THREE.MathUtils.smoothstep(away, far - OVER, far)
    ROCK_SHARE.value = near
    if (rock.current) rock.current.visible = near > 0
    if (rockFar.current) rockFar.current.visible = near < 1
    if (frost.current) frost.current.visible = near > 0
    built.village.setDrawRange(0, near > 0 ? Infinity : cornersOfSize(built, away * TWO_PIXELS))
  })
  return (
    <>
      <mesh ref={rock} geometry={built.rock} material={look} receiveShadow />
      <mesh ref={rockFar} geometry={built.rockFar} material={lookFar} receiveShadow />
      <mesh ref={frost} geometry={built.ferns} material={glaze} />
    </>
  )
}

/** Alfhollt, the rock where the hidden people live: found at the end of the dark wood, small things made to be looked at close */
export function ElfRock() {
  const scans = useScans()
  const { scene: rocks } = useCreature('rocks')
  const built = useMemo(() => buildElfRock(unitShapes(rocks)), [rocks])
  const gifts = useMemo(() => giftGeometries(), [])
  const look = useMemo(() => elfRockLook(scans, rockPictures(rocks).color), [scans, rocks])
  const lookFar = useMemo(() => elfRockLook(scans, rockPictures(rocks).color, true), [scans, rocks])
  const materials = useMemo(() => ({ village: villageMaterial(), glow: glowMaterial(), fern: fernMaterial(), frost: frostMaterial(), sprites: spriteMaterial() }), [])
  const group = useRef<THREE.Group>(null)
  const present = useRef<THREE.Group>(null)
  const [gift, setGift] = useState(-1)
  useSolids(SOLIDS)
  useLamp(WINDOW_LAMP)
  useEffect(() => setFlow(built.flow), [built])
  useEffect(() => {
    resetLife()
    return resetLife
  }, [])
  // Everything built here is ours to hand back
  useEffect(() => () => [built.rock, built.rockFar, built.village, built.glow, built.ferns, built.sprites, ...gifts].forEach((g) => g.dispose()), [built, gifts])
  useEffect(() => () => [look, lookFar, ...Object.values(materials)].forEach((m) => m.dispose()), [look, lookFar, materials])
  useLife(group, STONE, setGift)
  // The gift pops in when it arrives or changes
  useFrame(() => {
    const k = Math.min(1, (performance.now() / 1000 - live.popAt) / 0.45)
    present.current?.scale.setScalar(0.3 + 0.7 * (1 - (1 - k) * (1 - k)))
  })
  return (
    <group ref={group} position={[X, Y0, Z]} rotation={[0, YAW, 0]}>
      <RockAndFrost built={built} look={look} lookFar={lookFar} frost={materials.frost} />
      <mesh geometry={built.village} material={materials.village} receiveShadow />
      <mesh geometry={built.glow} material={materials.glow} />
      <mesh geometry={built.ferns} material={materials.fern} receiveShadow />
      <mesh geometry={built.sprites} material={materials.sprites} frustumCulled={false} renderOrder={2} raycast={() => null} />
      <group ref={present} position={[0.05, 0.072, 2.55]} rotation={[0, 0.6, 0]}>
        {gift >= 0 && <mesh geometry={gifts[gift]} material={materials.village} />}
      </group>
      <ElfRockTouch spots={built.spots} gift={gift} onGift={setGift} />
    </group>
  )
}

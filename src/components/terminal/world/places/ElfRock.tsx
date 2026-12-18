'use client'

import React, { useEffect, useMemo, useRef, useState } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import { useSolids, type Solid } from '../colliders'
import { useCreature } from '../creatures/models'
import { useLamp, type Lamp } from '../lamps'
import { useScans } from '../scans'
import { PLACES, levelOf } from '../terrain'
import { WINDOWS } from './elfRockBehaviour'
import { buildElfRock } from './elfRockBuild'
import { giftGeometries } from './elfRockGifts'
import { live, resetLife, useLife } from './elfRockLife'
import { glowMaterial, levels, setFlow, spriteMaterial } from './elfRockMagic'
import { elfRockLook } from './elfRockLook'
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

/** Alfhollt, the rock where the hidden people live: found at the end of the dark wood, small things made to be looked at close */
export function ElfRock() {
  const scans = useScans()
  const { scene: rocks } = useCreature('rocks')
  const built = useMemo(() => buildElfRock(unitShapes(rocks)), [rocks])
  const gifts = useMemo(() => giftGeometries(), [])
  const look = useMemo(() => elfRockLook(scans, rockPictures(rocks).color), [scans, rocks])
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
  useEffect(() => () => [built.rock, built.village, built.glow, built.ferns, built.sprites, ...gifts].forEach((g) => g.dispose()), [built, gifts])
  useEffect(() => () => [look, ...Object.values(materials)].forEach((m) => m.dispose()), [look, materials])
  useLife(group, STONE, setGift)
  // The gift pops in when it arrives or changes
  useFrame(() => {
    const k = Math.min(1, (performance.now() / 1000 - live.popAt) / 0.45)
    present.current?.scale.setScalar(0.3 + 0.7 * (1 - (1 - k) * (1 - k)))
  })
  return (
    <group ref={group} position={[X, Y0, Z]} rotation={[0, YAW, 0]}>
      <mesh geometry={built.rock} material={look} receiveShadow />
      <mesh geometry={built.village} material={materials.village} receiveShadow />
      <mesh geometry={built.glow} material={materials.glow} />
      <mesh geometry={built.ferns} material={materials.fern} receiveShadow />
      <mesh geometry={built.ferns} material={materials.frost} />
      <mesh geometry={built.sprites} material={materials.sprites} frustumCulled={false} renderOrder={2} raycast={() => null} />
      <group ref={present} position={[0.05, 0.072, 2.55]} rotation={[0, 0.6, 0]}>
        {gift >= 0 && <mesh geometry={gifts[gift]} material={materials.village} />}
      </group>
      <ElfRockTouch spots={built.spots} gift={gift} onGift={setGift} />
    </group>
  )
}

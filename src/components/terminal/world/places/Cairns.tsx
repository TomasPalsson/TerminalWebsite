'use client'

import React, { useEffect, useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import { Glow } from '../../room/Glow'
import { useSolids } from '../colliders'
import { sceneStore } from '../../sceneStore'
import { useCreature } from '../creatures/models'
import { spared } from '../creatures/thrift'
import { useLamp, type Lamp } from '../lamps'
import { useScans } from '../scans'
import { shadowNear, thinningShadow } from '../shade'
import { groundAt } from '../terrain'
import { SOLIDS, SPOTS, STONES_TO, cairnGeometry, stonesShown } from './cairnsBuild'
import { CAIRN_FADE, FADE, cairnLook } from './cairnsLook'
import { fineLook } from './fineLook'
import { rockPictures } from './stoneSurface'
import { unitShapes } from './woodStones'

/** How far a cairn and its shadow go from where it stands */
const SHADOW_REACH = 2
/** A cairn with its lantern, in metres */
const TALL = 0.95
const FLAME = new THREE.SphereGeometry(0.034, 10, 8).scale(1, 1.5, 1)

function Lantern({ x, z, seed }: { x: number; z: number; seed: number }) {
  const y = groundAt(x, z)
  const lamp = useMemo<Lamp>(() => ({ at: [x, y + 0.85, z], color: '#ffad5c', intensity: 2.6, distance: 7, level: () => 0.9 + 0.1 * Math.sin(performance.now() * 0.011 + seed) * Math.sin(performance.now() * 0.0047 + seed * 3) }), [x, y, z, seed])
  useLamp(lamp)
  return (
    <>
      <mesh geometry={FLAME} position={[x, y + 0.76, z]}>
        <meshBasicMaterial color={[5, 2.6, 1]} toneMapped={false} />
      </mesh>
      <Glow at={[x, y + 0.06, z]} size={[3.4, 3.4]} turn={[-Math.PI / 2, 0, 0]} color="#ff9a45" level={0.2} />
    </>
  )
}

/** The way between places, marked as it always has been here */
export function Cairns() {
  const scans = useScans()
  const { scene: rocks } = useCreature('rocks')
  const stones = useMemo(() => SPOTS.map((_, i) => cairnGeometry(unitShapes(rocks), i)), [rocks])
  const piles = useRef<THREE.Group>(null)
  const shade = useMemo(() => thinningShadow(SHADOW_REACH, TALL), [])
  useEffect(() => () => shade.depth.dispose(), [shade])
  // Each cairn is a mesh of its own: those out of the picture are not drawn, those far off neither, and only the near throw a shadow.
  // Neither is seen to go: the stones thin out before they are let go, and so do the shadows.
  useFrame(({ camera }) => {
    const sparing = spared(sceneStore.getState().quality)
    const gone = (sparing ? STONES_TO.spared : STONES_TO.full) - FADE.short
    CAIRN_FADE.value.set(gone - FADE.over, gone)
    shade.eye.copy(camera.position)
    piles.current?.children.forEach((pile, i) => {
      const [x, z] = SPOTS[i]
      pile.visible = stonesShown(Math.hypot(camera.position.x - x, camera.position.z - z), sparing, pile.visible)
      pile.castShadow = shadowNear(camera.position, x, z, SHADOW_REACH, TALL)
    })
  })
  const look = useMemo(() => cairnLook(fineLook({ scans, rocks: rockPictures(rocks), key: 'cairns' })), [scans, rocks])
  useSolids(SOLIDS)
  return (
    <>
      <group ref={piles}>
        {stones.map((pile, i) => (
          <mesh key={i} geometry={pile} material={look} customDepthMaterial={shade.depth} castShadow receiveShadow />
        ))}
      </group>
      {SPOTS.map(([x, z], i) => (
        <Lantern key={i} x={x} z={z} seed={i * 1.7} />
      ))}
    </>
  )
}

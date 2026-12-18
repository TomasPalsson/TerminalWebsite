'use client'

import React, { useMemo } from 'react'
import * as THREE from 'three'
import { Glow } from '../../room/Glow'
import { useSolids } from '../colliders'
import { useCreature } from '../creatures/models'
import { useLamp, type Lamp } from '../lamps'
import { useScans } from '../scans'
import { groundAt } from '../terrain'
import { SOLIDS, SPOTS, cairnsGeometry } from './cairnsBuild'
import { cairnLook } from './cairnsLook'
import { fineLook } from './fineLook'
import { rockPictures } from './stoneSurface'
import { unitShapes } from './woodStones'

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
  const stones = useMemo(() => cairnsGeometry(unitShapes(rocks)), [rocks])
  const look = useMemo(() => cairnLook(fineLook({ scans, rocks: rockPictures(rocks), key: 'cairns' })), [scans, rocks])
  useSolids(SOLIDS)
  return (
    <>
      <mesh geometry={stones} material={look} castShadow receiveShadow />
      {SPOTS.map(([x, z], i) => (
        <Lantern key={i} x={x} z={z} seed={i * 1.7} />
      ))}
    </>
  )
}

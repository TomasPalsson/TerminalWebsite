'use client'

import React, { useMemo } from 'react'
import * as THREE from 'three'
import { Glow } from '../../room/Glow'
import { box, mergeParts, rod, type Part } from '../../room/geometry'
import { seededRandom } from '../../random'
import { useSolids, type Solid } from '../colliders'
import { useLamp, type Lamp } from '../lamps'
import { groundAt } from '../terrain'

/** Along the ways from the cabin to everywhere else */
const SPOTS: [number, number][] = [
  [-6, 12], [-16, 18], [8, 13], [19, 15], [12, -5], [20, -10], [-9, -8], [2, -22], [4, -32], [-24, -20], [-38, -30], [-50, -40],
  [40, -15], [54, -17], [66, -18], [40, 26], [46, 35], [58, 50], [-12, 34], [-40, 34], [-54, 43],
]
const SOLIDS: Solid[] = SPOTS.map(([x, z]) => ({ x, z, r: 0.32 }))

/** Stones piled knee high by travellers, the top one wearing snow, with a lantern stood on it */
function cairnParts(x: number, z: number, seed: number): Part[] {
  const random = seededRandom(seed)
  const y = groundAt(x, z)
  const stones = [0.36, 0.31, 0.26, 0.2].map((w, i): Part => ({
    shape: box(w * 2 * (0.9 + random() * 0.2), 0.17, w * 1.7, 0.05),
    color: ['#2b2d33', '#34363c', '#26282d', '#3a3b40'][i],
    at: [x + (random() - 0.5) * 0.07, y + 0.07 + i * 0.16, z + (random() - 0.5) * 0.07],
    turn: [(random() - 0.5) * 0.16, random() * 3, (random() - 0.5) * 0.16],
  }))
  return [
    ...stones,
    { shape: box(0.34, 0.035, 0.3, 0.015), color: '#dfe9f5', at: [x, y + 0.655, z] },
    { shape: box(0.15, 0.02, 0.15), color: '#15161a', at: [x, y + 0.685, z] },
    ...[[-1, -1], [-1, 1], [1, -1], [1, 1]].map(([a, b]): Part => ({ shape: rod(0.006, 0.16, 6), color: '#15161a', at: [x + a * 0.06, y + 0.77, z + b * 0.06] })),
    { shape: rod(0.1, 0.06, 4, 0.02), color: '#15161a', at: [x, y + 0.88, z], turn: [0, Math.PI / 4, 0] },
  ]
}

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
  const stones = useMemo(() => mergeParts(SPOTS.flatMap(([x, z], i) => cairnParts(x, z, i + 5))), [])
  useSolids(SOLIDS)
  return (
    <>
      <mesh geometry={stones} castShadow receiveShadow>
        <meshStandardMaterial vertexColors roughness={0.9} />
      </mesh>
      {SPOTS.map(([x, z], i) => (
        <Lantern key={i} x={x} z={z} seed={i * 1.7} />
      ))}
    </>
  )
}

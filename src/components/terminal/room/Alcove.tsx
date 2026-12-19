'use client'

import React from 'react'
import { ALCOVE, ROOM } from '../exhibits'
import { useConcrete, useSurface } from '../surfaces'

const W = ALCOVE.maxX - ALCOVE.minX
const D = ALCOVE.maxZ - ALCOVE.minZ
const H = ROOM.ceilingY - ROOM.floorY
const CX = (ALCOVE.minX + ALCOVE.maxX) / 2
const CZ = (ALCOVE.minZ + ALCOVE.maxZ) / 2
const CY = (ROOM.floorY + ROOM.ceilingY) / 2

/** The nook off the left wall: floor, ceiling and three walls, painted like the room it opens from */
export function Alcove() {
  const concrete = useConcrete([1.6, 1.2])
  const parquet = useSurface('floor', [1.6, 1])
  const plaster = <meshStandardMaterial color="#b09a80" bumpMap={concrete} bumpScale={1.6} roughness={0.92} />
  return (
    <group>
      <mesh position={[CX, ROOM.floorY, CZ]} rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
        <planeGeometry args={[W, D]} />
        <meshStandardMaterial {...parquet} color="#c9a98a" roughness={0.75} />
      </mesh>
      <mesh position={[CX, ROOM.ceilingY, CZ]} rotation={[Math.PI / 2, 0, 0]}>
        <planeGeometry args={[W, D]} />
        <meshStandardMaterial color="#24262b" roughness={1} />
      </mesh>
      <mesh position={[CX, CY, ALCOVE.minZ]} receiveShadow>
        <planeGeometry args={[W, H]} />
        {plaster}
      </mesh>
      <mesh position={[CX, CY, ALCOVE.maxZ]} rotation={[0, Math.PI, 0]} receiveShadow>
        <planeGeometry args={[W, H]} />
        <meshStandardMaterial color="#48695a" bumpMap={concrete} bumpScale={1.6} roughness={0.92} />
      </mesh>
      {/* Far wall, dark so the portal on it reads as a hole into somewhere else */}
      <mesh position={[ALCOVE.minX, CY, CZ]} rotation={[0, Math.PI / 2, 0]} receiveShadow>
        <planeGeometry args={[D, H]} />
        <meshStandardMaterial color="#1d1a17" roughness={0.95} />
      </mesh>
    </group>
  )
}

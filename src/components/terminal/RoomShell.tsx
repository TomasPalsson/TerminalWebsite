'use client'

import React, { useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import { MeshReflectorMaterial } from '@react-three/drei'
import * as THREE from 'three'
import { ALCOVE, DESK_TOP_Y, ROOM, WINDOW } from './exhibits'
import { useAccentColor } from './accent'
import { useSceneStore } from './sceneStore'
import { QUALITY } from './quality'
import { DISCO_COLORS } from './RoomEffects'
import { useConcrete, useSurface } from './surfaces'
import { Alcove } from './room/Alcove'
import { Rug } from './room/Rug'
import { WallPanels } from './room/WallPanels'

const FLOOR_Y = ROOM.floorY
const ROOM_W = ROOM.maxX - ROOM.minX
const ROOM_D = ROOM.maxZ - ROOM.minZ
const ROOM_H = ROOM.ceilingY - ROOM.floorY
const ROOM_CX = (ROOM.minX + ROOM.maxX) / 2
const ROOM_CZ = (ROOM.minZ + ROOM.maxZ) / 2
const ROOM_CY = (ROOM.floorY + ROOM.ceilingY) / 2
const WALL_THICKNESS = 0.16
/** Top of the opening into the nook */
export const LINTEL_Y = 1.95
/** Clay plaster: pale and warm enough for the wall lights to carry across the room */
const WALL_COLOR = '#b09a80'
/** The wall with the door, painted */
const REAR_COLOR = '#48695a'

type Panel = { position: [number, number, number]; size: [number, number, number] }

/** The back wall is four slabs around the window opening */
function backWallPanels(): Panel[] {
  const z = ROOM.minZ - WALL_THICKNESS / 2
  const left = WINDOW.x - WINDOW.width / 2
  const right = WINDOW.x + WINDOW.width / 2
  const bottom = WINDOW.y - WINDOW.height / 2
  const top = WINDOW.y + WINDOW.height / 2
  const slab = (x0: number, x1: number, y0: number, y1: number): Panel => ({
    position: [(x0 + x1) / 2, (y0 + y1) / 2, z],
    size: [x1 - x0, y1 - y0, WALL_THICKNESS],
  })
  return [
    slab(ROOM.minX, left, ROOM.floorY, ROOM.ceilingY),
    slab(right, ROOM.maxX, ROOM.floorY, ROOM.ceilingY),
    slab(left, right, ROOM.floorY, bottom),
    slab(left, right, top, ROOM.ceilingY),
  ]
}

const BACK_WALL = backWallPanels()

function Walls() {
  const concrete = useConcrete([2.4, 1.2])
  const wall = <meshStandardMaterial color={WALL_COLOR} bumpMap={concrete} bumpScale={1.6} roughness={0.92} />
  return (
    <group>
      {BACK_WALL.map(({ position, size }, i) => (
        <mesh key={i} position={position} castShadow receiveShadow>
          <boxGeometry args={size} />
          <meshStandardMaterial color="#1d1a17" roughness={0.95} />
        </mesh>
      ))}
      <mesh position={[ROOM_CX, ROOM_CY, ROOM.maxZ]} rotation={[0, Math.PI, 0]} receiveShadow>
        <planeGeometry args={[ROOM_W, ROOM_H]} />
        <meshStandardMaterial color={REAR_COLOR} bumpMap={concrete} bumpScale={1.6} roughness={0.92} />
      </mesh>
      {/* The left wall stops where the nook opens, with a lintel over the opening */}
      <mesh position={[ROOM.minX, ROOM_CY, (ROOM.minZ + ALCOVE.minZ) / 2]} rotation={[0, Math.PI / 2, 0]} receiveShadow>
        <planeGeometry args={[ALCOVE.minZ - ROOM.minZ, ROOM_H]} />
        {wall}
      </mesh>
      <mesh position={[ROOM.minX, (LINTEL_Y + ROOM.ceilingY) / 2, (ALCOVE.minZ + ALCOVE.maxZ) / 2]} rotation={[0, Math.PI / 2, 0]}>
        <planeGeometry args={[ALCOVE.maxZ - ALCOVE.minZ, ROOM.ceilingY - LINTEL_Y]} />
        {wall}
      </mesh>
      <mesh position={[ROOM.maxX, ROOM_CY, ROOM_CZ]} rotation={[0, -Math.PI / 2, 0]} receiveShadow>
        <planeGeometry args={[ROOM_D, ROOM_H]} />
        {wall}
      </mesh>
      <mesh position={[ROOM_CX, ROOM.ceilingY, ROOM_CZ]} rotation={[Math.PI / 2, 0, 0]}>
        <planeGeometry args={[ROOM_W, ROOM_D]} />
        <meshStandardMaterial color="#24262b" roughness={1} />
      </mesh>
      {/* Ceiling beams give the wide shots some depth */}
      {[0.2, 1.7, 3.2, 4.7].map((z) => (
        <mesh key={z} position={[ROOM_CX, ROOM.ceilingY - 0.06, z]} receiveShadow>
          <boxGeometry args={[ROOM_W, 0.12, 0.14]} />
          <meshStandardMaterial color="#2b211a" roughness={0.8} />
        </mesh>
      ))}
    </group>
  )
}

/** Polished herringbone; mirrors the window and the neon when effects are on */
function Floor({ reflective }: { reflective: boolean }) {
  const parquet = useSurface('floor', [3.2, 3])
  return (
    <mesh position={[ROOM_CX, FLOOR_Y, ROOM_CZ]} rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
      <planeGeometry args={[ROOM_W, ROOM_D]} />
      {reflective ? (
        <MeshReflectorMaterial
          // Without its normal map, which the reflection would smear along
          map={parquet.map}
          roughnessMap={parquet.roughnessMap}
          color="#c9a98a"
          roughness={0.75}
          metalness={0}
          resolution={512}
          blur={[420, 160]}
          mixBlur={1}
          mixStrength={0.55}
          mixContrast={1}
          mirror={0.3}
        />
      ) : (
        <meshStandardMaterial {...parquet} color="#c9a98a" roughness={0.75} />
      )}
    </mesh>
  )
}

const DESK = { width: 2.6, depth: 1.7, thickness: 0.055, z: 0.15 } as const

/** Walnut slab on black steel frames, with a strip of light along the back edge */
function Desk() {
  const walnut = useSurface('walnut', [1.6, 1])
  const accent = useAccentColor()
  const underside = DESK_TOP_Y - DESK.thickness
  const legHeight = underside - FLOOR_Y
  const steel = <meshStandardMaterial color="#14161a" metalness={0.75} roughness={0.4} />
  return (
    <group position={[0, 0, DESK.z]}>
      <mesh position={[0, DESK_TOP_Y - DESK.thickness / 2, 0]} receiveShadow castShadow>
        <boxGeometry args={[DESK.width, DESK.thickness, DESK.depth]} />
        <meshStandardMaterial {...walnut} color="#b08d72" roughness={0.85} envMapIntensity={1.2} />
      </mesh>
      {[-1.12, 1.12].map((x) => (
        <group key={x} position={[x, 0, 0]}>
          {[-0.68, 0.68].map((z) => (
            <mesh key={z} position={[0, FLOOR_Y + legHeight / 2, z]} castShadow receiveShadow>
              <boxGeometry args={[0.05, legHeight, 0.05]} />
              {steel}
            </mesh>
          ))}
          {[FLOOR_Y + 0.025, underside - 0.02].map((y) => (
            <mesh key={y} position={[0, y, 0]} castShadow receiveShadow>
              <boxGeometry args={[0.05, 0.04, 1.36]} />
              {steel}
            </mesh>
          ))}
        </group>
      ))}
      {/* Accent light under the front edge, spilling on the floor */}
      <mesh position={[0, underside - 0.008, DESK.depth / 2 - 0.1]}>
        <boxGeometry args={[DESK.width - 0.3, 0.008, 0.012]} />
        <meshStandardMaterial color="#000" emissive={accent} emissiveIntensity={2.4} />
      </mesh>
    </group>
  )
}

const SKIRTING: [number, number, number, number][] = [
  [ROOM_CX, ROOM.minZ + 0.012, ROOM_W, 0],
  [ROOM_CX, ROOM.maxZ - 0.012, ROOM_W, 0],
  [ROOM.minX + 0.012, (ROOM.minZ + ALCOVE.minZ) / 2, ALCOVE.minZ - ROOM.minZ, Math.PI / 2],
  [ROOM.maxX - 0.012, ROOM_CZ, ROOM_D, Math.PI / 2],
]

const WASH_COLOR = '#ffa765'
/** Left wall: both from the ceiling strip. Right wall: one from the strip, one from the lamp beside the sofa. */
const WASH_SPOTS: [number, number, number][] = [[-2.5, 2.0, 0.7], [-2.3, 2.0, 3.5], [2.5, 2.0, 0.5], [2.66, 0.26, 2.12]]

/**
 * Warm strips tucked along the top of both long walls: they wash the posters and set amber against the blue
 * outside. Party mode recolours these same lights, because adding new ones would recompile every material.
 */
function WallWash({ fill }: { fill: boolean }) {
  const party = useSceneStore((s) => s.party)
  // The walls throw the pendant's light back; brightening these costs nothing, another light would
  const bounce = useSceneStore((s) => (s.roomLights ? 1.45 : 1))
  const lights = useRef<THREE.Group>(null)
  const spots = fill ? WASH_SPOTS : [WASH_SPOTS[0], WASH_SPOTS[2]]
  const intensity = fill ? 4.6 : 6.5

  useFrame(({ clock }, delta) => {
    const t = clock.getElapsedTime()
    lights.current?.children.forEach((child, i) => {
      const light = child as THREE.PointLight
      light.color.set(party ? DISCO_COLORS[(Math.floor(t * 2) + i) % DISCO_COLORS.length] : WASH_COLOR)
      light.intensity = party ? intensity * (2.2 + Math.sin(t * 6 + i * 2) * 1.2) : THREE.MathUtils.damp(light.intensity, intensity * bounce, 4, delta)
    })
  })

  return (
    <>
      {[-1, 1].map((side) => (
        <mesh key={side} position={[side * (ROOM.maxX - 0.07), ROOM.ceilingY - 0.16, ROOM_CZ]}>
          <boxGeometry args={[0.02, 0.02, ROOM_D - 0.3]} />
          <meshStandardMaterial color="#000" emissive="#ff9d57" emissiveIntensity={1.6} />
        </mesh>
      ))}
      <group ref={lights}>
        {spots.map((position) => (
          <pointLight key={position.join()} position={position} color={WASH_COLOR} intensity={intensity} distance={fill ? 5 : 6} decay={1.5} />
        ))}
      </group>
    </>
  )
}

/** Static shell of the room. Always visible. */
export function Room({ reflective }: { reflective: boolean }) {
  const tier = QUALITY[useSceneStore((s) => s.quality)]
  return (
    <group>
      <Walls />
      <Alcove />
      <Floor reflective={reflective && tier.mirrorFloor} />
      <WallPanels />
      <Rug />
      <WallWash fill={tier.fillLights} />
      <Desk />
      {SKIRTING.map(([x, z, length, rotation], i) => (
        <mesh key={i} position={[x, FLOOR_Y + 0.05, z]} rotation={[0, rotation, 0]} receiveShadow>
          <boxGeometry args={[length, 0.1, 0.024]} />
          <meshStandardMaterial color="#15171b" roughness={0.6} />
        </mesh>
      ))}
    </group>
  )
}

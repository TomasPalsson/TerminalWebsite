'use client'

import React, { useMemo } from 'react'
import * as THREE from 'three'
import { ROOM } from '../exhibits'
import { useAccentColor } from '../accent'
import { seededRandom } from '../random'
import { useSceneStore } from '../sceneStore'
import { TOUCH } from '../touch/things'
import { Touchable } from '../touch/Touchable'
import { box, lathe, rod, tube, type Part } from './geometry'
import { Glow } from './Glow'
import { SHELF } from './placements'
import { solid } from './Solid'

const F = ROOM.floorY
const WALL = ROOM.maxZ - 0.012
const LAMP = { x: 2.92, z: 4.82, shade: 1.5 } as const
const WARM = '#ffb268'

const LampStand = solid(() => [
  { shape: lathe([[0, 0], [0.14, 0], [0.14, 0.012], [0.02, 0.026], [0, 0.03]]), color: '#a9803c' },
  { shape: rod(0.009, LAMP.shade + 0.1, 16), color: '#a9803c', at: [0, (LAMP.shade + 0.1) / 2, 0] },
], { roughness: 0.3, metalness: 0.85 })

/** Standard lamp behind the armchair, with the light it throws painted on the walls around it */
function FloorLamp() {
  const on = useSceneStore((s) => s.floorLamp)
  return (
    <>
      <Touchable touch={TOUCH.floorLamp} at={[LAMP.x, F, LAMP.z]}>
        <LampStand />
        <mesh position={[0, LAMP.shade, 0]}>
          <cylinderGeometry args={[0.12, 0.2, 0.26, 40, 1, true]} />
          <meshStandardMaterial color="#d9b98a" emissive={WARM} emissiveIntensity={on ? 0.85 : 0} roughness={0.9} side={THREE.DoubleSide} />
        </mesh>
        <mesh position={[0, LAMP.shade - 0.02, 0]}>
          <sphereGeometry args={[0.035, 18, 14]} />
          <meshStandardMaterial color="#fff" emissive="#ffd9a0" emissiveIntensity={on ? 5 : 0} />
        </mesh>
      </Touchable>
      <Glow at={[LAMP.x - 0.25, F + LAMP.shade + 0.1, WALL]} size={[2.6, 2.6]} turn={[0, Math.PI, 0]} color={WARM} level={on ? 0.3 : 0} />
      <Glow at={[ROOM.maxX - 0.01, F + LAMP.shade + 0.1, LAMP.z - 0.1]} size={[2, 2.4]} turn={[0, -Math.PI / 2, 0]} color={WARM} level={on ? 0.22 : 0} />
    </>
  )
}

const CLOTH = ['#7a2e26', '#23423c', '#b98a3a', '#2d3550', '#6b5a46', '#8d8674', '#3a2433', '#4d6b4a']

/** A run of upright books leaning a little, from x to the right */
function bookRow(seed: number, x: number, y: number, count: number): Part[] {
  const random = seededRandom(seed)
  let at = x
  return Array.from({ length: count }, (_, i): Part[] => {
    const [w, h, d] = [0.018 + random() * 0.02, 0.19 + random() * 0.08, 0.14 + random() * 0.04]
    at += w + 0.002
    const color = CLOTH[Math.floor(random() * CLOTH.length)]
    const lean = i === count - 1 ? 0.12 : 0
    const place: [number, number, number] = [at - w / 2 + lean * 0.1, y + h / 2, 0.02]
    return [
      { shape: box(w, h, d, 0.002), color, at: place, turn: [0, 0, lean] },
      { shape: box(w + 0.001, 0.006, d + 0.001, 0.0005), color: '#c9ad6a', at: [place[0], y + h * 0.82, 0.02], turn: [0, 0, lean] },
    ]
  }).flat()
}

/** Lying flat, each turned its own way */
const bookStack = (seed: number, x: number, y: number, count: number): Part[] => {
  const random = seededRandom(seed)
  return Array.from({ length: count }, (_, i): Part => ({ shape: box(0.2, 0.026, 0.145, 0.002), color: CLOTH[Math.floor(random() * CLOTH.length)], at: [x, y + 0.013 + i * 0.027, 0.01], turn: [0, (random() - 0.5) * 0.35, 0] }))
}

/** Whatever the shelves were missing: books between the instruments, and a trailing jar or two */
const ShelfBooks = solid(() => [
  ...bookRow(0x1c, -0.2, 1.63, 7),
  ...bookStack(0x2d, -0.02, 0.65, 4),
  ...bookRow(0x3e, 0.02, 1.14, 5),
  ...bookRow(0x4f, 0.26, 2.12, 6),
  ...bookStack(0x5a, -0.34, 2.12, 5),
  { shape: lathe([[0, 0], [0.035, 0], [0.04, 0.01], [0.04, 0.08], [0.03, 0.095], [0.03, 0.11]]), color: '#a35b3a', at: [0.2, 1.63, 0.03] },
], { roughness: 0.75, bump: 0.3 })

/** Warm tape under each shelf, washing the back wall */
function ShelfLights() {
  return (
    <>
      {[0.6, 1.09, 1.58, 2.07].map((y) => (
        <React.Fragment key={y}>
          <mesh position={[SHELF.x, F + y, SHELF.z + 0.12]}>
            <boxGeometry args={[0.82, 0.006, 0.01]} />
            <meshStandardMaterial color="#000" emissive="#ffae62" emissiveIntensity={2.2} />
          </mesh>
          <Glow at={[SHELF.x, F + y - 0.12, WALL]} size={[1.3, 0.75]} turn={[0, Math.PI, 0]} color="#ff9f50" level={0.4} />
        </React.Fragment>
      ))}
    </>
  )
}

const CHEVRON = tube([[-0.2, 0.12, 0], [-0.07, 0.004, 0], [-0.066, 0, 0], [-0.07, -0.004, 0], [-0.2, -0.12, 0]], 0.0085, 10, 40)
const CURSOR = tube([[0.03, -0.12, 0], [0.12, -0.12, 0], [0.21, -0.12, 0]], 0.0085, 10, 12)

/** A prompt in neon over the door */
function NeonPrompt() {
  const accent = useAccentColor()
  const glass = useMemo(() => new THREE.MeshStandardMaterial({ color: '#000', emissiveIntensity: 3.2 }), [])
  glass.emissive.set(accent)
  return (
    <>
      <group position={[-1.35, 1.72, WALL - 0.04]} rotation={[0, Math.PI, 0]}>
        <mesh geometry={CHEVRON} material={glass} />
        <mesh geometry={CURSOR} material={glass} />
      </group>
      <Glow at={[-1.35, 1.72, WALL]} size={[1.9, 1.3]} turn={[0, Math.PI, 0]} color={accent} level={0.34} />
    </>
  )
}

/** The wall behind the desk: somewhere to read, next to the fire */
export function ReadingCorner() {
  return (
    <>
      <FloorLamp />
      <group position={[SHELF.x, F, SHELF.z]} rotation={[0, Math.PI, 0]}>
        <ShelfBooks />
      </group>
      <ShelfLights />
      <NeonPrompt />
    </>
  )
}

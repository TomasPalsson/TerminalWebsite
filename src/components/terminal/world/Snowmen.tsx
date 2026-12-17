'use client'

import React, { useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import { playFx } from '../../../utils/roomFx'
import { rod, mergeParts, tube, type Part } from '../room/geometry'
import { sceneStore } from '../sceneStore'
import { Touchable } from '../touch/Touchable'
import type { Touch } from '../touch/touches'
import { useSolids, type Solid } from './colliders'
import { useTarget, type Target } from './targets'
import { groundAt } from './terrain'

type Snowman = { x: number; z: number; turn: number; size: number; scarf: string; hat: string; name: string }
/** A family of three by the path, facing whoever comes out of the door */
const FAMILY: Snowman[] = [
  { x: 5.2, z: 12.6, turn: -2.6, size: 1, scarf: '#a5261f', hat: '#17181b', name: 'Jón' },
  { x: 6.8, z: 11.4, turn: -2.2, size: 0.85, scarf: '#2c5c8a', hat: '#5a2a4d', name: 'Gunna' },
  { x: 6.5, z: 13.4, turn: -2.5, size: 0.55, scarf: '#c99a2e', hat: '#2f5a3a', name: 'Siggi' },
]
const SOLIDS: Solid[] = FAMILY.map(({ x, z, size }) => ({ x, z, r: 0.42 * size }))

/** A rolled ball: never quite round, with a flat where it was set down */
function ball(radius: number, seed: number): THREE.BufferGeometry {
  const g = new THREE.SphereGeometry(radius, 36, 26)
  const p = g.attributes.position
  for (let i = 0; i < p.count; i++) {
    const [x, y, z] = [p.getX(i), p.getY(i), p.getZ(i)]
    const lump = 1 + 0.03 * Math.sin((x * 3) / radius + seed) * Math.sin((y * 2.6) / radius + seed * 2) + 0.012 * Math.sin((z * 6) / radius + seed)
    p.setXYZ(i, x * lump, Math.max(y * lump, -radius * 0.82), z * lump)
  }
  g.computeVertexNormals()
  return g
}

const COAL = '#101114'
const coal = (x: number, y: number, z: number): Part => ({ shape: new THREE.IcosahedronGeometry(0.02, 1), color: COAL, at: [x, y, z] })

const body = (scarf: string): Part[] => [
  { shape: ball(0.4, 1), color: '#dfe9f5', at: [0, 0.3, 0] },
  { shape: ball(0.29, 4), color: '#e4edf8', at: [0.01, 0.83, 0] },
  ...[0.72, 0.84, 0.95].map((y) => coal(0, y, 0.287 - Math.abs(y - 0.84) * 0.25)),
  { shape: new THREE.TorusGeometry(0.165, 0.042, 12, 36), color: scarf, at: [0, 1.06, 0], turn: [Math.PI / 2 + 0.1, 0, 0] },
  { shape: tube([[0.1, 1.05, 0.15], [0.15, 0.95, 0.25], [0.13, 0.78, 0.29], [0.17, 0.66, 0.29]], 0.034, 8, 24), color: scarf },
  // Arms of driftwood
  ...[-1, 1].flatMap((s): Part[] => [
    { shape: tube([[s * 0.24, 0.9, 0], [s * 0.46, 1.02, 0.06], [s * 0.66, 1.2, 0.05]], 0.012, 6, 20), color: '#3d2c20' },
    { shape: tube([[s * 0.57, 1.11, 0.055], [s * 0.7, 1.11, 0.1]], 0.007, 5, 8), color: '#3d2c20' },
    { shape: tube([[s * 0.6, 1.14, 0.052], [s * 0.6, 1.26, 0.09]], 0.007, 5, 8), color: '#3d2c20' },
  ]),
]
const head: Part[] = [
  { shape: ball(0.2, 7), color: '#e6eefa', at: [0, 0.17, 0] },
  coal(-0.07, 0.22, 0.178),
  coal(0.07, 0.22, 0.178),
  ...[-0.08, -0.04, 0, 0.04, 0.08].map((x) => ({ ...coal(x, 0.105 + x * x * 5, 0.182 - x * x * 2), shape: new THREE.IcosahedronGeometry(0.011, 1) })),
  { shape: rod(0.022, 0.2, 12, 0.003), color: '#d9701f', at: [0, 0.165, 0.28], turn: [Math.PI / 2 - 0.05, 0, 0] },
]
const hatParts = (color: string): Part[] => [
  { shape: rod(0.2, 0.018, 36), color, at: [0, 0, 0] },
  { shape: rod(0.125, 0.2, 36, 0.135), color, at: [0, 0.1, 0] },
  { shape: rod(0.129, 0.035, 36), color: '#8c1f1a', at: [0, 0.03, 0] },
  { shape: rod(0.13, 0.02, 30, 0.11), color: '#dfe9f5', at: [0, 0.208, 0] },
]

type Hat = { velocity: THREE.Vector3; loose: number }
/** Seconds a hat lies in the snow before it is back on */
const HAT_RETURNS = 7

/** Moves a hat that has been knocked off: up, over, into the snow, and after a while back on */
function fall(hat: THREE.Group | null, state: Hat, size: number, delta: number) {
  if (!hat || state.loose <= 0) return
  state.loose -= delta
  if (state.loose <= 0) {
    hat.position.set(0, HAT_ON, 0)
    hat.rotation.set(-0.08, 0, 0.1)
    return
  }
  state.velocity.y -= 9.8 * delta
  hat.position.addScaledVector(state.velocity, delta / size)
  if (hat.position.y > 0.04) hat.rotation.x += delta * 7
  else {
    hat.position.y = 0.04
    state.velocity.multiplyScalar(0.2)
  }
}

function Snowman({ man }: { man: Snowman }) {
  const { x, z, turn, size, scarf, hat: hatColor, name } = man
  const y = groundAt(x, z)
  const shapes = useMemo(() => ({ body: mergeParts(body(scarf)), head: mergeParts(head), hat: mergeParts(hatParts(hatColor)) }), [scarf, hatColor])
  const skull = useRef<THREE.Group>(null)
  const hat = useRef<THREE.Group>(null)
  const flying = useRef<Hat>({ velocity: new THREE.Vector3(), loose: 0 })
  const target = useMemo<Target>(
    () => ({
      at: new THREE.Vector3(x, y + 1.1 * size, z),
      r: 0.42 * size,
      hit: (velocity) => {
        if (flying.current.loose > 0) return
        flying.current.loose = HAT_RETURNS
        flying.current.velocity.set(velocity.x * 0.14, 3.2, velocity.z * 0.14).applyAxisAngle(UP, -turn)
        if (sceneStore.getState().sound) playFx('squeak')
      },
    }),
    [x, y, z, size, turn]
  )
  useTarget(target)
  const touch = useMemo<Touch>(() => ({ label: `${name} · F throws a snowball`, fx: 'crunchSnow', motion: 'wobble' }), [name])
  useFrame(({ camera }, delta) => {
    if (skull.current) {
      // Follows you with its eyes, but only when you are not looking straight at it
      const want = Math.atan2(camera.position.x - x, camera.position.z - z) - turn
      const near = Math.hypot(camera.position.x - x, camera.position.z - z) < 9
      const goal = near ? THREE.MathUtils.clamp(Math.atan2(Math.sin(want), Math.cos(want)), -1.1, 1.1) : 0
      skull.current.rotation.y = THREE.MathUtils.damp(skull.current.rotation.y, goal, 0.9, delta)
    }
    fall(hat.current, flying.current, size, delta)
  })
  const material = <meshStandardMaterial vertexColors roughness={0.88} side={THREE.DoubleSide} />
  return (
    <Touchable touch={touch} at={[x, y, z]}>
      <group rotation={[0, turn, 0]} scale={size}>
        <mesh geometry={shapes.body} castShadow receiveShadow>{material}</mesh>
        <group ref={skull} position={[0, 1.06, 0]}>
          <mesh geometry={shapes.head} castShadow>{material}</mesh>
        </group>
        <group ref={hat} position={[0, HAT_ON, 0]} rotation={[-0.08, 0, 0.1]}>
          <mesh geometry={shapes.hat} castShadow>{material}</mesh>
        </group>
      </group>
    </Touchable>
  )
}
const UP = new THREE.Vector3(0, 1, 0)
const HAT_ON = 1.4

export function Snowmen() {
  useSolids(SOLIDS)
  return FAMILY.map((man) => <Snowman key={man.name} man={man} />)
}

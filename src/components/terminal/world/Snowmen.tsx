'use client'

import React, { useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import { playFx } from '../../../utils/roomFx'
import { sceneStore } from '../sceneStore'
import { Touchable } from '../touch/Touchable'
import type { Touch } from '../touch/touches'
import { useSolids, type Solid } from './colliders'
import { fineLook, mergeFine } from './places/fineLook'
import { useScans } from './scans'
import { bodyParts, hatParts, headParts } from './snowmanParts'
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

function Snowman({ man, look }: { man: Snowman; look: THREE.Material }) {
  const { x, z, turn, size, scarf, hat: hatColor, name } = man
  const y = groundAt(x, z)
  const shapes = useMemo(() => ({ body: mergeFine(bodyParts(scarf)), head: mergeFine(headParts()), hat: mergeFine(hatParts(hatColor)) }), [scarf, hatColor])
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
  return (
    <Touchable touch={touch} at={[x, y, z]}>
      <group rotation={[0, turn, 0]} scale={size}>
        <mesh geometry={shapes.body} material={look} castShadow receiveShadow />
        <group ref={skull} position={[0, 1.06, 0]}>
          <mesh geometry={shapes.head} material={look} castShadow />
        </group>
        <group ref={hat} position={[0, HAT_ON, 0]} rotation={[-0.08, 0, 0.1]}>
          <mesh geometry={shapes.hat} material={look} castShadow />
        </group>
      </group>
    </Touchable>
  )
}
const UP = new THREE.Vector3(0, 1, 0)
const HAT_ON = 1.4

export function Snowmen() {
  useSolids(SOLIDS)
  const scans = useScans()
  // One look for all of them, laid on in each ball's own space: heads turn and hats fly
  const look = useMemo(() => fineLook({ scans, own: true, key: 'snowmen' }), [scans])
  return FAMILY.map((man) => <Snowman key={man.name} man={man} look={look} />)
}

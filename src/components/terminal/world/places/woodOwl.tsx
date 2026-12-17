'use client'

import React, { useMemo, useState } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import { Touchable } from '../../touch/Touchable'
import type { Touch } from '../../touch/touches'
import type { Perch } from './woodLayout'
import { OwlRig, type OwlPart } from './woodOwlRig'
import { owlBody, owlEyes, owlHead, owlWing } from './woodOwlShape'

const HIT_SIZE: [number, number, number] = [0.5, 0.6, 0.5]
const EYES = new THREE.MeshBasicMaterial({ vertexColors: true, color: new THREE.Color(2.4, 1.7, 0.4), toneMapped: false })

/** What the owl is made of: body, head and eyes, folded wings, and open ones for flying */
function OwlModel({ rig, perch }: { rig: OwlRig; perch: Perch }) {
  const shapes = useMemo(() => ({ body: owlBody(), head: owlHead(), eyes: owlEyes(), wing: owlWing() }), [])
  const material = useMemo(() => new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95, side: THREE.DoubleSide }), [])
  const bind = (name: OwlPart) => (object: THREE.Object3D | null) => rig.bind(name, object)
  return (
    <group ref={bind('root')} position={[perch.x, perch.y, perch.z]} rotation-y={perch.face}>
      <group ref={bind('pivot')}>
        <mesh geometry={shapes.body} material={material} />
        <group ref={bind('head')} position={[0, 0.27, 0.01]}>
          <mesh geometry={shapes.head} material={material} />
          <mesh ref={bind('eyes')} geometry={shapes.eyes} material={EYES} position={[0, 0.085, 0]} />
        </group>
        <group ref={bind('wingL')} position={[0.09, 0.2, 0]} visible={false}>
          <mesh geometry={shapes.wing} material={material} />
        </group>
        <group ref={bind('wingR')} position={[-0.09, 0.2, 0]} scale={[-1, 1, 1]} visible={false}>
          <mesh geometry={shapes.wing} material={material} />
        </group>
      </group>
    </group>
  )
}

/** The owl on a dead tree's limb: watches you, blinks, hoots when touched, and goes to another tree */
export function Owl({ perches, start }: { perches: Perch[]; start: number }) {
  const [at, setAt] = useState(start)
  const [aloft, setAloft] = useState(false)
  const rig = useMemo(() => new OwlRig(perches, start, { aloft: setAloft, landed: setAt }), [perches, start])
  const touch = useMemo<Touch>(() => ({ label: 'Owl · say hello', act: () => rig.greet() }), [rig])
  useFrame((state, dt) => rig.frame(state.camera.position, Math.min(dt, 0.05), state.clock.elapsedTime))
  const perch = perches[at]
  return (
    <>
      <OwlModel rig={rig} perch={perch} />
      {!aloft && <Touchable touch={touch} at={[perch.x, perch.y + 0.22, perch.z]} size={HIT_SIZE} />}
    </>
  )
}

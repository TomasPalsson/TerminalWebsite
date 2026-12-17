'use client'

import React, { useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import type { Exhibit } from './exhibits'
import { Interactive } from './RoomExhibits'
import { reactions } from './reactions'

const YELLOW = '#ffc400'
const ORANGE = '#ff7a1a'

/** A sphere pushed into a duck's hull: flat keel, full chest, tail flicked up at the back */
function hullGeometry() {
  const g = new THREE.SphereGeometry(0.05, 48, 36)
  const p = g.attributes.position as THREE.BufferAttribute
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i) / 0.05
    const y = p.getY(i) / 0.05
    const z = p.getZ(i) / 0.05
    const back = Math.max(0, -z)
    const tail = Math.pow(back, 3)
    p.setXYZ(
      i,
      x * 0.05 * (1 - tail * 0.62) * (1 + Math.max(0, z) * 0.04),
      Math.max(-0.03, y * 0.042 * (1 - tail * 0.45) + tail * 0.034),
      z * 0.062
    )
  }
  g.computeVertexNormals()
  return g
}

/** Upper and lower bill */
function Beak() {
  const orange = <meshPhysicalMaterial color={ORANGE} roughness={0.4} clearcoat={0.4} />
  return (
    <>
      <mesh position={[0, 0.0865, 0.062]} rotation={[-0.16, 0, 0]} scale={[1.15, 0.34, 1]} castShadow>
        <sphereGeometry args={[0.0135, 28, 20]} />
        {orange}
      </mesh>
      <mesh position={[0, 0.081, 0.059]} rotation={[0.18, 0, 0]} scale={[0.95, 0.28, 0.85]}>
        <sphereGeometry args={[0.0135, 28, 20]} />
        {orange}
      </mesh>
    </>
  )
}

/** Plays one squash-and-hop each time the duck is activated */
function useHop() {
  const body = useRef<THREE.Group>(null)
  const seen = useRef(reactions.duck)
  const hop = useRef(0)
  useFrame((_, delta) => {
    if (!body.current) return
    if (reactions.duck !== seen.current) {
      seen.current = reactions.duck
      hop.current = 1
    }
    if (hop.current > 0) {
      hop.current = Math.max(0, hop.current - delta * 2.2)
      const t = 1 - hop.current
      const bounce = Math.sin(t * Math.PI) * 0.06
      body.current.position.y = bounce
      body.current.scale.set(1 + Math.sin(t * Math.PI * 2) * 0.15, 1 - Math.sin(t * Math.PI * 2) * 0.15, 1)
    } else {
      body.current.position.y = 0
      body.current.scale.setScalar(1)
    }
  })

  return body
}

/** Rubber duck that squashes and hops when activated */
export function Duck({ exhibit }: { exhibit: Exhibit }) {
  const body = useHop()
  const hull = useMemo(() => hullGeometry(), [])

  return (
    <Interactive exhibit={exhibit}>
      {(highlighted) => {
        const rubber = <meshPhysicalMaterial color={YELLOW} roughness={0.34} clearcoat={0.5} clearcoatRoughness={0.25} emissive={YELLOW} emissiveIntensity={highlighted ? 0.35 : 0.02} />
        return (
          <group ref={body}>
            <mesh geometry={hull} position={[0, 0.03, 0]} castShadow receiveShadow>
              {rubber}
            </mesh>
            <mesh position={[0, 0.089, 0.026]} scale={[1, 0.96, 1.02]} castShadow receiveShadow>
              <sphereGeometry args={[0.032, 40, 30]} />
              {rubber}
            </mesh>
            {[-1, 1].map((side) => (
              <group key={side}>
                <mesh position={[side * 0.043, 0.038, -0.008]} rotation={[0.35, side * -0.18, side * 0.12]} scale={[0.28, 0.62, 1]} castShadow>
                  <sphereGeometry args={[0.03, 28, 20]} />
                  {rubber}
                </mesh>
                <mesh position={[side * 0.0145, 0.099, 0.0525]} scale={[1, 1.15, 0.6]}>
                  <sphereGeometry args={[0.0052, 20, 16]} />
                  <meshPhysicalMaterial color="#0b0b0d" roughness={0.08} clearcoat={1} />
                </mesh>
              </group>
            ))}
            <Beak />
          </group>
        )
      }}
    </Interactive>
  )
}

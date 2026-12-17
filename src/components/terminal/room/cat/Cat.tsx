'use client'

import React, { useEffect, useMemo, useRef } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import * as THREE from 'three'
import type { Exhibit } from '../../exhibits'
import { Interactive } from '../../RoomExhibits'
import { reactions } from '../../reactions'
import { useSceneStore } from '../../sceneStore'
import type { Quality } from '../../quality'
import { box, rod, tube } from '../geometry'
import { FACE, HEAD, HEAD_TURN, NECK, buildCat } from './catShape'
import { HEAD_LIFT, furMaterial, furUniforms, type FurUniforms } from './fur'

/** Layers of fur: each is the whole cat drawn once more */
const SHELLS: Record<Quality, number> = { high: 18, medium: 13, low: 9, minimal: 5 }

/** Seconds it stays up after being petted */
const AWAKE_SECONDS = 7

/** Asleep, an ear flicks now and then; petted, it looks up for a while and settles again */
function useCatLife(uniforms: FurUniforms, highlighted: boolean) {
  const life = useRef(uniforms)
  const seen = useRef(reactions.cat)
  const awakeUntil = useRef(0)
  const twitch = useRef({ ear: 0, at: 4 })
  useFrame(({ clock }, delta) => {
    const t = clock.getElapsedTime()
    if (reactions.cat !== seen.current) {
      seen.current = reactions.cat
      awakeUntil.current = t + AWAKE_SECONDS
    }
    life.current.uTime.value = t
    life.current.uAwake.value = THREE.MathUtils.damp(life.current.uAwake.value, t < awakeUntil.current ? 1 : 0, 3, delta)
    life.current.uGlow.value = THREE.MathUtils.damp(life.current.uGlow.value, highlighted ? 1 : 0, 8, delta)
    const since = t - twitch.current.at
    if (since > 0.5) twitch.current = { ear: Math.random() < 0.5 ? 0 : 1, at: t + 2 + Math.random() * 6 }
    const flick = since > 0 ? Math.sin(since * Math.PI * 4) * (1 - since * 2) : 0
    life.current.uEar.value.set(twitch.current.ear === 0 ? flick : 0, twitch.current.ear === 1 ? flick : 0)
  })
}

const EYELID = tube([[-0.0085, 0.001, -0.0025], [-0.003, -0.0022, 0.0006], [0.003, -0.0022, 0.0006], [0.0085, 0.001, -0.0025]], 0.0009, 6, 14)
const EYE = new THREE.SphereGeometry(0.0082, 20, 14)
const PUPIL = new THREE.SphereGeometry(0.0066, 14, 12)
const NOSE = new THREE.SphereGeometry(0.0042, 14, 10)
const MOUTH = box(0.0009, 0.006, 0.001, 0.0002)
const WHISKER = rod(0.00022, 0.052, 4, 0.0001).translate(0, 0.026, 0)

function Eye({ side, uniforms }: { side: number; uniforms: FurUniforms }) {
  const ball = useRef<THREE.Group>(null)
  const lid = useRef<THREE.Mesh>(null)
  useFrame(({ clock }) => {
    const blink = Math.sin(clock.getElapsedTime() * 1.3) > 0.985 ? 0 : 1
    const open = THREE.MathUtils.smoothstep(uniforms.uAwake.value, 0.35, 0.85) * blink
    if (ball.current) ball.current.scale.y = Math.max(0.001, open * 0.76)
    if (ball.current) ball.current.visible = open > 0.05
    if (lid.current) lid.current.visible = open < 0.4
  })
  return (
    <group position={FACE.eye(side)} rotation={[0, HEAD_TURN + side * 0.35, side * 0.16]}>
      <mesh ref={lid} geometry={EYELID} position={[0, 0, 0.0035]}>
        <meshStandardMaterial color="#2a0f06" roughness={0.8} />
      </mesh>
      <group ref={ball} position={[0, 0, -0.003]}>
        <mesh geometry={EYE}>
          <meshPhysicalMaterial color="#a8a03a" roughness={0.08} clearcoat={1} emissive="#6b6a14" emissiveIntensity={0.25} />
        </mesh>
        <mesh geometry={PUPIL} position={[0, 0, 0.0028]} scale={[0.6, 1, 0.9]}>
          <meshPhysicalMaterial color="#050505" roughness={0.05} clearcoat={1} />
        </mesh>
      </group>
    </group>
  )
}

/** Eyes, nose and whiskers; follows the same head movement the fur shader makes */
function Face({ uniforms }: { uniforms: FurUniforms }) {
  const head = useRef<THREE.Group>(null)
  useFrame(() => {
    const lift = uniforms.uAwake.value
    head.current?.rotation.set(HEAD_LIFT.pitch * lift, HEAD_LIFT.yaw * lift, 0, 'YXZ')
    head.current?.position.set(NECK[0], NECK[1] + HEAD_LIFT.rise * lift, NECK[2])
  })
  return (
    <group ref={head}>
      <group position={[-NECK[0], -NECK[1], -NECK[2]]}>
        {[-1, 1].map((side) => (
          <React.Fragment key={side}>
            <Eye side={side} uniforms={uniforms} />
            {[-0.28, 0, 0.28].map((tilt) => (
              <mesh key={tilt} geometry={WHISKER} position={FACE.whisker(side)} rotation={[0.25, HEAD_TURN, side * (-1.75 + tilt)]}>
                <meshBasicMaterial color="#cfc3b2" transparent opacity={0.55} />
              </mesh>
            ))}
          </React.Fragment>
        ))}
        <mesh geometry={NOSE} position={FACE.nose} rotation={[0.3, HEAD_TURN, 0]} scale={[1.15, 0.75, 0.7]}>
          <meshStandardMaterial color="#b5574c" roughness={0.45} />
        </mesh>
        <mesh geometry={MOUTH} position={[FACE.nose[0], FACE.nose[1] - 0.006, FACE.nose[2] - 0.0005]} rotation={[0, HEAD_TURN, 0]}>
          <meshStandardMaterial color="#4a1d12" roughness={0.8} />
        </mesh>
      </group>
    </group>
  )
}

/** Only the visitor's camera sees this layer: the floor's mirror and the mouse do without it */
const FUR_LAYER = 1
/** Beyond this distance, in metres, two layers of fur fall on the same pixel */
const CLOSE = 1.2

const IDENTITY = new THREE.Matrix4()
const AT = new THREE.Vector3()

function Fur({ uniforms, shells }: { uniforms: FurUniforms; shells: number }) {
  const geometry = useMemo(() => buildCat(), [])
  const material = useMemo(() => furMaterial(uniforms, NECK, [HEAD[0], HEAD[1] + 0.028, 0.027]), [uniforms])
  const fur = useRef<THREE.InstancedMesh>(null)
  const camera = useThree((s) => s.camera)
  useEffect(() => {
    for (let i = 0; i < shells; i++) fur.current?.setMatrixAt(i, IDENTITY)
    if (!fur.current) return
    fur.current.instanceMatrix.needsUpdate = true
    fur.current.layers.set(FUR_LAYER)
    camera.layers.enable(FUR_LAYER)
  }, [shells, camera])
  const depth = useRef(uniforms.uShells)
  useFrame(() => {
    if (!fur.current) return
    const count = fur.current.getWorldPosition(AT).distanceTo(camera.position) > CLOSE ? Math.ceil(shells * 0.55) : shells
    fur.current.count = count
    depth.current.value = count
  })
  return (
    <>
      <instancedMesh ref={fur} args={[geometry, material, shells]} receiveShadow frustumCulled={false} />
      {/* The bare cat, never drawn: casts the shadow and catches clicks */}
      <mesh geometry={geometry} castShadow>
        <meshBasicMaterial colorWrite={false} depthWrite={false} />
      </mesh>
    </>
  )
}

function CatBody({ highlighted }: { highlighted: boolean }) {
  const shells = SHELLS[useSceneStore((s) => s.quality)]
  const uniforms = useMemo(() => furUniforms(shells), [shells])
  useCatLife(uniforms, highlighted)
  return (
    <>
      <Fur uniforms={uniforms} shells={shells} />
      <Face uniforms={uniforms} />
    </>
  )
}

/** Asleep on the warmest thing in the room */
export function Cat({ exhibit }: { exhibit: Exhibit }) {
  return <Interactive exhibit={exhibit}>{(highlighted) => <CatBody highlighted={highlighted} />}</Interactive>
}

'use client'

import React, { useEffect, useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import { ROOM } from './exhibits'
import { useSceneStore } from './sceneStore'
import { useEasedIntensity, useLazyShadow } from './SceneLighting'
import { Model } from './SceneModels'
import { MODEL_TOUCH } from './touch/things'
import { Touchable } from './touch/Touchable'
import { applyXray } from './xray'
import { startParty, stopParty } from '../../utils/audio'

/** Pendant lamp in the middle of the ceiling; on while walking so the walls are visible */
export function RoomLights({ on }: { on: boolean }) {
  const light = useEasedIntensity<THREE.SpotLight>(on ? 26 : 0, 4)
  useLazyShadow(light)
  const lamp = useRef<THREE.Group>(null)
  // Like a wild wall on a film set: it would hang in front of whatever the camera came to look at
  const parked = useSceneStore((s) => !s.walk && (s.film || s.focusedExhibit !== null))
  const glow = useRef(0)
  const target = useMemo(() => {
    const t = new THREE.Object3D()
    t.position.set(0, -3, 0)
    return t
  }, [])
  useFrame((_, delta) => {
    glow.current = THREE.MathUtils.damp(glow.current, on ? 5 : 0, 4, delta)
    // The bulb is part of the model and only its glow map lights up
    lamp.current?.traverse((obj) => {
      const material = (obj as THREE.Mesh).material as THREE.MeshStandardMaterial | undefined
      if (material?.emissiveMap) material.emissiveIntensity = glow.current
    })
  })
  return (
    <group position={[0, ROOM.ceilingY, 1.9]}>
      <group ref={lamp} visible={!parked}>
        <Touchable touch={MODEL_TOUCH.pendant!}>
          <Model name="pendant" scale={0.62} />
        </Touchable>
      </group>
      <primitive object={target} />
      <spotLight
        ref={light}
        position={[0, -0.78, 0]}
        target={target}
        color="#ffdcae"
        intensity={0}
        distance={9}
        angle={1.25}
        penumbra={0.8}
        decay={1.6}
        castShadow
        shadow-mapSize-width={1024}
        shadow-mapSize-height={1024}
        shadow-bias={-0.0008}
        shadow-normalBias={0.03}
      />
    </group>
  )
}

export const DISCO_COLORS = ['#ff2d95', '#22c55e', '#38bdf8', '#facc15', '#a855f7']

/** Mirror ball and the chiptune; the colours come from the wall lights (see WallWash) */
export function Disco({ on }: { on: boolean }) {
  const ball = useRef<THREE.Mesh>(null)
  const soundOn = useSceneStore((s) => s.sound)

  useEffect(() => {
    if (on && soundOn) startParty()
    else stopParty()
    return () => stopParty()
  }, [on, soundOn])

  useFrame(({ clock }) => {
    if (!on) return
    const t = clock.getElapsedTime()
    if (ball.current) ball.current.rotation.y = t * 0.8
  })

  if (!on) return null
  return (
    <group>
      <mesh ref={ball} position={[0, ROOM.ceilingY - 0.35, 2.2]} castShadow>
        <sphereGeometry args={[0.16, 24, 16]} />
        <meshStandardMaterial color="#d4d4d8" metalness={1} roughness={0.15} flatShading emissive="#ffffff" emissiveIntensity={0.15} />
      </mesh>
    </group>
  )
}

/**
 * Wraps desk clutter; when gravity is off every direct child drifts up, bobs and slowly tumbles,
 * and settles back when gravity returns.
 */
export function FloatGroup({ children }: { children: React.ReactNode }) {
  const group = useRef<THREE.Group>(null)
  const gravity = useSceneStore((s) => s.gravity)
  const lift = useRef(0)

  useFrame(({ clock }, delta) => {
    if (!group.current) return
    lift.current = THREE.MathUtils.damp(lift.current, gravity ? 0 : 1, 2, delta)
    const t = clock.getElapsedTime()
    group.current.children.forEach((child, i) => {
      const base = (child.userData.baseY ??= child.position.y) as number
      const rise = lift.current * (child.userData.rise ?? 0.35 + (i % 4) * 0.12)
      child.position.y = base + rise + Math.sin(t * 1.1 + i) * 0.03 * lift.current
      child.rotation.z = Math.sin(t * 0.6 + i * 2) * 0.25 * lift.current
      child.rotation.x = Math.cos(t * 0.5 + i) * 0.2 * lift.current
    })
  })

  return <group ref={group}>{children}</group>
}

const CONFETTI_COUNT = 350
const CONFETTI_LIFE = 3.2

/** Burst of coloured confetti from above the desk whenever `celebrateNonce` changes */
export function Confetti() {
  const nonce = useSceneStore((s) => s.celebrateNonce)
  const points = useRef<THREE.Points>(null)
  const seen = useRef(nonce)
  const age = useRef(CONFETTI_LIFE)
  const velocities = useRef(new Float32Array(CONFETTI_COUNT * 3))

  const geometry = useMemo(() => {
    const g = new THREE.BufferGeometry()
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(CONFETTI_COUNT * 3), 3))
    const colors = new Float32Array(CONFETTI_COUNT * 3)
    const palette = DISCO_COLORS.map((c) => new THREE.Color(c))
    for (let i = 0; i < CONFETTI_COUNT; i++) {
      const c = palette[i % palette.length]
      colors.set([c.r, c.g, c.b], i * 3)
    }
    g.setAttribute('color', new THREE.BufferAttribute(colors, 3))
    return g
  }, [])

  useFrame((_, delta) => {
    if (!points.current) return
    const attr = points.current.geometry.attributes.position as THREE.BufferAttribute
    const arr = attr.array as Float32Array
    if (nonce !== seen.current) {
      seen.current = nonce
      age.current = 0
      for (let i = 0; i < CONFETTI_COUNT; i++) {
        arr.set([0, 1.3, 1.2], i * 3)
        velocities.current.set([(Math.random() - 0.5) * 3, Math.random() * 2.5 + 0.5, (Math.random() - 0.5) * 3], i * 3)
      }
    }
    if (age.current >= CONFETTI_LIFE) {
      points.current.visible = false
      return
    }
    points.current.visible = true
    age.current += delta
    const v = velocities.current
    for (let i = 0; i < CONFETTI_COUNT; i++) {
      v[i * 3 + 1] -= 3.5 * delta
      arr[i * 3] += v[i * 3] * delta
      arr[i * 3 + 1] += v[i * 3 + 1] * delta
      arr[i * 3 + 2] += v[i * 3 + 2] * delta
      if (arr[i * 3 + 1] < ROOM.floorY) arr[i * 3 + 1] = ROOM.floorY
    }
    attr.needsUpdate = true
    const material = points.current.material as THREE.PointsMaterial
    material.opacity = 1 - age.current / CONFETTI_LIFE
  })

  return (
    <points ref={points} geometry={geometry} visible={false}>
      <pointsMaterial size={0.03} vertexColors transparent opacity={1} sizeAttenuation depthWrite={false} />
    </points>
  )
}

/** Green wireframe view of every lit mesh (the CRT face stays solid so you can still read it) */
export function XRay({ enabled, children }: { enabled: boolean; children: React.ReactNode }) {
  const group = useRef<THREE.Group>(null)
  useEffect(() => {
    if (group.current && enabled) return applyXray(group.current)
  }, [enabled])
  return <group ref={group}>{children}</group>
}

'use client'

import React, { useEffect, useMemo, useRef } from 'react'
import { Environment, Lightformer } from '@react-three/drei'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import { RectAreaLightUniformsLib } from 'three/examples/jsm/lights/RectAreaLightUniformsLib.js'
import { ROOM, WINDOW } from './exhibits'
import { useAccentColor } from './accent'
import { reactions } from './reactions'

let areaLightsReady = false
const initAreaLights = () => {
  if (areaLightsReady) return
  RectAreaLightUniformsLib.init()
  areaLightsReady = true
}

/**
 * Keeps a light's intensity easing toward `target`. Lights stay mounted at zero rather than being
 * unmounted: changing the number of lights recompiles every material and drops frames.
 */
export function useEasedIntensity<T extends THREE.Light>(target: number, speed = 6) {
  const ref = useRef<T>(null)
  useFrame((_, delta) => {
    if (ref.current) ref.current.intensity = THREE.MathUtils.damp(ref.current.intensity, target, speed, delta)
  })
  return ref
}

/**
 * For lights whose surroundings barely move: redraws the shadow map a few times a second instead of every
 * frame, and not at all while the light is off.
 */
export function useLazyShadow<T extends THREE.SpotLight>(lightRef: React.RefObject<T | null>, every = 12) {
  const frame = useRef(0)
  useFrame(() => {
    if (!lightRef.current) return
    lightRef.current.shadow.autoUpdate = false
    const due = frame.current % every === 0 && lightRef.current.intensity > 0.05
    // The first frames always draw, so the map exists before it is sampled
    if (due || frame.current < 3) lightRef.current.shadow.needsUpdate = true
    frame.current += 1
  })
}

/** Soft reflections for every PBR surface: the window, the lamp and a faint ceiling bounce. Baked once, no downloads. */
function Reflections() {
  return (
    <Environment resolution={256} frames={1} environmentIntensity={0.5}>
      <color attach="background" args={['#020305']} />
      <Lightformer form="rect" color="#58cfc4" intensity={1.5} position={[0, 1.2, -4]} scale={[8, 2.6, 1]} />
      <Lightformer form="rect" color="#8a5cf0" intensity={0.8} position={[0, 3, -4]} scale={[8, 0.9, 1]} />
      <Lightformer form="circle" color="#ffc48a" intensity={4} position={[-3, 2, 1]} scale={0.9} />
      <Lightformer form="rect" color="#ffd9b0" intensity={0.35} position={[0, 4, 2]} rotation={[Math.PI / 2, 0, 0]} scale={[5, 5, 1]} />
    </Environment>
  )
}

/** Cold light from outside: a soft area light at the pane plus a moon beam that throws the mullions onto the floor */
function WindowLight() {
  const area = useRef<THREE.RectAreaLight>(null)
  const moon = useRef<THREE.SpotLight>(null)
  useLazyShadow(moon)
  const target = useMemo(() => {
    const t = new THREE.Object3D()
    t.position.set(-0.5, ROOM.floorY, 1.9)
    return t
  }, [])

  useFrame(({ clock }) => {
    if (!area.current) return
    // Breathes with the curtains outside
    const t = clock.getElapsedTime()
    area.current.intensity = 1.5 + Math.sin(t * 0.23) * 0.25 + Math.sin(t * 0.61) * 0.12
  })

  return (
    <>
      <rectAreaLight
        ref={area}
        position={[WINDOW.x, WINDOW.y, ROOM.minZ + 0.02]}
        rotation={[0, Math.PI, 0]}
        width={WINDOW.width}
        height={WINDOW.height}
        color="#5fc9d0"
        intensity={1.5}
      />
      <primitive object={target} />
      <spotLight
        ref={moon}
        position={[2.6, 4.4, -5.2]}
        target={target}
        color="#9fc4ff"
        intensity={70}
        angle={0.42}
        penumbra={0.4}
        distance={16}
        decay={1.8}
        castShadow
        shadow-mapSize-width={2048}
        shadow-mapSize-height={2048}
        shadow-camera-near={2}
        shadow-bias={-0.0004}
        shadow-normalBias={0.025}
      />
    </>
  )
}

/** Light thrown forward by the CRT onto the keyboard and desk; surges whenever the terminal prints */
function ScreenLight({ power }: { power: boolean }) {
  const color = useAccentColor()
  const light = useRef<THREE.RectAreaLight>(null)
  const level = useRef(0)
  const pulse = useRef(0)
  const seen = useRef(reactions.screen)

  useFrame(({ clock }, delta) => {
    if (!light.current) return
    if (reactions.screen !== seen.current) {
      seen.current = reactions.screen
      pulse.current = 1
    }
    pulse.current = Math.max(0, pulse.current - delta * 2.5)
    level.current = THREE.MathUtils.damp(level.current, power ? 1 : 0, 7, delta)
    const t = clock.getElapsedTime()
    light.current.intensity = level.current * (1.7 + Math.sin(t * 17) * 0.05 + Math.sin(t * 3.1) * 0.08 + pulse.current * 2.4)
  })

  return <rectAreaLight ref={light} position={[0, 0.41, 0.3]} rotation={[0.25, Math.PI, 0]} width={0.34} height={0.27} color={color} intensity={0} />
}

/** Everything that lights the room except the desk lamp, pendant and party lights, which live with their models */
export function SceneLighting({ power }: { power: boolean }) {
  useEffect(initAreaLights, [])
  return (
    <>
      <ambientLight intensity={0.5} color="#8ba3c7" />
      <Reflections />
      <WindowLight />
      <ScreenLight power={power} />
    </>
  )
}

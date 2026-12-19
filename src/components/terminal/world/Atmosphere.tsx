'use client'

import React, { useEffect, useMemo, useRef } from 'react'
import { useTexture } from '@react-three/drei'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import { AuroraPanorama, MOUNTAINS_URL } from '../aurora'
import { QUALITY } from '../quality'
import { sceneStore, useSceneStore } from '../sceneStore'
import { allLamps, nearestLamps } from './lamps'
import { WATER_FRAG, WATER_VERT } from './seaShader'
import { WORLD_AURORA_FRAG } from './auroraShader'
import { DOME_FRAG, DOME_VERT, MOON } from './sky'
import { Streaks } from './Streaks'
import { auroraUniforms, newSkyClock, shapeAurora, skyNow, stepSky } from './skyStep'
import { SEA_LEVEL } from './terrain'
import { LAND_MAP_SIZE, landTexture } from './Land'
import { keep } from './strike'
import { worldUniforms } from './worldUniforms'

export { Snowfall } from './Weather'

/** Draws the aurora all the way round and keeps the shared uniforms current */
export function Heavens() {
  const { aurora } = QUALITY[useSceneStore((s) => s.quality)]
  const panorama = useMemo(() => new AuroraPanorama(aurora, 2, { fragment: WORLD_AURORA_FRAG, uniforms: auroraUniforms }), [aurora])
  const mountains = keep(useTexture(MOUNTAINS_URL))
  // Made by hand: as JSX, the uniforms would be copied and stop being shared
  const dome = useMemo(() => new THREE.ShaderMaterial({ vertexShader: DOME_VERT, fragmentShader: DOME_FRAG, uniforms: worldUniforms, side: THREE.BackSide, depthWrite: false }), [])
  const uniforms = useRef(worldUniforms)
  useEffect(() => () => panorama.dispose(), [panorama])
  const storm = useRef(panorama.uniforms.uStorm)
  useEffect(() => {
    storm.current = panorama.uniforms.uStorm
  }, [panorama])
  const sky = useMemo(() => ({ clock: newSkyClock(), shape: () => shapeAurora(skyNow.life, worldUniforms.uStorm.value) }), [])

  useFrame(({ gl, clock }, delta) => {
    const u = uniforms.current
    const t = clock.getElapsedTime() + 40
    const { quality } = sceneStore.getState()
    u.uThrift.value = quality === 'low' || quality === 'minimal' ? 1 : 0
    u.uStorm.value = THREE.MathUtils.damp(u.uStorm.value, sceneStore.getState().storm ? 1 : 0, 0.5, delta)
    storm.current.value = u.uStorm.value
    if (stepSky(sky.clock, t, u.uStorm.value)) panorama.redraw()
    panorama.render(gl, t, sky.shape)
    u.uTime.value = t
    u.uAurora.value = panorama.target.texture
    u.uMountains.value = mountains
  }, -1)

  return (
    <>
      <mesh material={dome} frustumCulled={false} renderOrder={-10} raycast={() => null}>
        <sphereGeometry args={[100, 48, 32]} />
      </mesh>
      <Streaks />
    </>
  )
}

/** Lamps the water can mirror; written every frame by Water */
const mirrored = { lamps: Array.from({ length: 4 }, () => new THREE.Vector4()), colors: Array.from({ length: 4 }, () => new THREE.Color()) }

const waterMaterial = () =>
  new THREE.ShaderMaterial({
    vertexShader: WATER_VERT,
    fragmentShader: WATER_FRAG,
    uniforms: { ...worldUniforms, uLand: { value: landTexture() }, uLandSize: { value: LAND_MAP_SIZE }, uLamps: { value: mirrored.lamps }, uLampColors: { value: mirrored.colors } },
  })

export function Water() {
  const material = useMemo(() => waterMaterial(), [])
  useFrame(() => {
    const lamps = allLamps().filter((l) => l.at[2] < -20).slice(0, 4)
    lamps.forEach((lamp, i) => {
      mirrored.lamps[i].set(...lamp.at, lamp.level?.() ?? 1)
      mirrored.colors[i].set(lamp.color)
    })
  })
  return (
    <mesh material={material} position={[0, SEA_LEVEL, -620]} rotation={[-Math.PI / 2, 0, 0]} raycast={() => null}>
      <planeGeometry args={[2600, 1220]} />
    </mesh>
  )
}

const LENT = 3
const SHADOW_REACH = 24

/** A few real lights that belong to whichever lamps are nearest (see lamps.ts) */
function LentLights() {
  const lent = useRef<(THREE.PointLight | null)[]>([])
  useFrame(({ camera }, delta) => {
    const near = nearestLamps(camera.position, LENT)
    lent.current.forEach((light, i) => {
      if (!light) return
      const lamp = near[i]
      const moving = lamp !== undefined && light.position.distanceToSquared(AT.set(...lamp.at)) > 0.01
      // Only moves while dark
      const goal = lamp && !moving ? lamp.intensity * (lamp.level?.() ?? 1) : 0
      light.intensity = THREE.MathUtils.damp(light.intensity, goal, 14, delta)
      if (!moving || light.intensity > 0.05) return
      light.position.set(...lamp.at)
      light.color.set(lamp.color)
      light.distance = lamp.distance
    })
  })
  return Array.from({ length: LENT }, (_, i) => (
    <pointLight
      key={i}
      ref={(light) => {
        lent.current[i] = light
      }}
      intensity={0}
      decay={1.7}
    />
  ))
}
const AT = new THREE.Vector3()
const NIGHT = new THREE.Color('#6f8fc4')

/** Moonlight with shadows around the visitor, light from the sky, and the lamps */
export function WorldLight() {
  const moon = useRef<THREE.DirectionalLight>(null)
  const sky = useRef<THREE.HemisphereLight>(null)
  const target = useMemo(() => new THREE.Object3D(), [])
  // They draw everything near a second time, which small graphics chips cannot afford
  const shadows = useSceneStore((s) => s.quality === 'high' || s.quality === 'medium')
  useFrame(({ camera }) => {
    if (!moon.current) return
    // Moves in whole steps, or the shadows' edges would crawl as you walk
    const step = (SHADOW_REACH * 2) / 2048
    const [x, z] = [Math.round(camera.position.x / step) * step, Math.round(camera.position.z / step) * step]
    target.position.set(x, camera.position.y - 1.6, z)
    moon.current.position.copy(target.position).addScaledVector(MOON, 60)
    sky.current?.color.copy(worldUniforms.uAuroraTint.value).lerp(NIGHT, 0.85)
  })
  return (
    <>
      <primitive object={target} />
      <directionalLight
        ref={moon}
        target={target}
        color="#b4ccff"
        intensity={1.7}
        castShadow={shadows}
        shadow-mapSize-width={2048}
        shadow-mapSize-height={2048}
        shadow-camera-left={-SHADOW_REACH}
        shadow-camera-right={SHADOW_REACH}
        shadow-camera-top={SHADOW_REACH}
        shadow-camera-bottom={-SHADOW_REACH}
        shadow-camera-near={10}
        shadow-camera-far={130}
        shadow-bias={-0.0005}
        shadow-normalBias={0.05}
      />
      <hemisphereLight ref={sky} args={['#6f8fc4', '#16223a', 0.42]} />
      <LentLights />
    </>
  )
}

'use client'

import React, { Suspense, useEffect, useRef } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import * as THREE from 'three'
import { Heavens, Snowfall, Water, WorldLight } from './Atmosphere'
import { QUALITY } from '../quality'
import { sceneStore, useSceneStore } from '../sceneStore'
import { Space } from './space/Space'
import { PlaceContext, arrived } from './place'
import { PLACES_ON_STAGE } from './places'
import { Footprints } from './Footprints'
import { HiddenLights } from './HiddenLights'
import { Lake } from './Lake'
import { Terrain } from './Land'
import { Signpost } from './Signpost'
import { SledgeRide } from './SledgeRide'
import { Snowballs } from './Snowballs'
import { Snowmen } from './Snowmen'
import { WorldSound } from './WorldSound'
import { coverPlaces, useScans } from './scans'
import { shadersReady } from './warmUp'
import { whereabouts } from './whereabouts'
import { worldUniforms } from './worldUniforms'

const FOG = { color: '#0b1d24', near: 30, far: 260 } as const
const FAR = 1600

const GAZE = new THREE.Euler(0, 0, 0, 'YXZ')

/** Lends the scene outdoor fog and eyesight, and gives the room's back on leaving */
function OutdoorView() {
  const get = useThree((s) => s.get)
  useEffect(() => {
    const { scene, camera } = get()
    const fog = scene.fog as THREE.Fog | null
    const lens = camera as THREE.PerspectiveCamera
    const before = { color: fog?.color.clone(), near: fog?.near ?? 1, far: fog?.far ?? 100, sight: lens.far, glow: scene.environmentIntensity }
    fog?.color.set(FOG.color)
    if (fog) Object.assign(fog, { near: FOG.near, far: FOG.far })
    scene.environmentIntensity = 0.12
    lens.far = FAR
    lens.updateProjectionMatrix()
    return () => {
      if (fog && before.color) {
        fog.color.copy(before.color)
        Object.assign(fog, { near: before.near, far: before.far })
      }
      scene.environmentIntensity = before.glow
      lens.far = before.sight
      lens.updateProjectionMatrix()
    }
  }, [get])
  useFrame(({ scene, camera }) => {
    GAZE.setFromQuaternion(camera.quaternion)
    Object.assign(whereabouts, { x: camera.position.x, z: camera.position.z, yaw: GAZE.y })
    // Far things fade into whatever the sky is doing
    const tint = worldUniforms.uAuroraTint.value
    ;(scene.fog as THREE.Fog | null)?.color.setRGB(0.018 + tint.r * 0.04, 0.045 + tint.g * 0.06, 0.07 + tint.b * 0.05)
  })
  return null
}

const materialsOf = (o: THREE.Object3D): THREE.Material[] => {
  const m = (o as THREE.Mesh).material
  return m ? (Array.isArray(m) ? m : [m]) : []
}
const texturesOf = (m: THREE.Material): THREE.Texture[] => {
  const own = Object.values(m).filter((v): v is THREE.Texture => v instanceof THREE.Texture)
  const uniforms = 'uniforms' in m ? Object.values((m as THREE.ShaderMaterial).uniforms).map((u) => u.value) : []
  return [...own, ...uniforms.filter((v): v is THREE.Texture => v instanceof THREE.Texture)]
}

/** Any target will do: shaders drawn into one differ from those drawn straight to the screen */
const offscreen = () => new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType })

/**
 * Readies everything in the dark. Left to the first picture, the driver would compile the shaders one at a time;
 * asked for all at once, it works on them side by side. Then a few frames for the textures, and the screen opens.
 */
function useCurtainUp(stage: React.RefObject<THREE.Group | null>) {
  const scans = useScans()
  const get = useThree((s) => s.get)
  const frames = useRef(-1)
  useEffect(() => {
    const { gl, scene, camera } = get()
    const group = stage.current
    if (!group?.parent) return
    const wings = group.parent
    coverPlaces(group, scans)
    const { postprocessing } = QUALITY[sceneStore.getState().quality]
    const target = postprocessing && sceneStore.getState().effects ? offscreen() : null
    const before = gl.getRenderTarget()
    gl.setRenderTarget(target)
    const ready = shadersReady(gl, group, camera, scene)
    gl.setRenderTarget(before)
    target?.dispose()
    let gone = false
    void ready.then(() => {
      if (gone) return
      // Pictures go up to the graphics card now too, not on the first frame they are seen
      group.traverse((o) => materialsOf(o).forEach((m) => texturesOf(m).forEach((t) => gl.initTexture(t))))
      wings.visible = true
      frames.current = 0
    })
    return () => {
      gone = true
    }
  }, [get, stage, scans])
  useFrame(() => {
    if (frames.current < 0) return
    frames.current += 1
    if (frames.current === 6) arrived()
  })
}

function CurtainUp({ stage }: { stage: React.RefObject<THREE.Group | null> }) {
  useCurtainUp(stage)
  return null
}

/** Land, sea and sky, without anything on them */
export function Wilderness({ children }: { children?: React.ReactNode }) {
  return (
    <PlaceContext.Provider value="world">
      <OutdoorView />
      <WorldLight />
      <Heavens />
      <Terrain />
      <Water />
      <Snowfall />
      {children}
    </PlaceContext.Provider>
  )
}

/** The world, hidden while the rocket is out in space, which is drawn instead */
function Earthbound({ children }: { children: React.ReactNode }) {
  const away = useSceneStore((s) => s.voyage === 'space')
  return (
    <>
      <group visible={!away}>
        <Wilderness>{children}</Wilderness>
      </group>
      {away && <Space />}
    </>
  )
}

/** Everything behind the door. Out of sight until it is ready to be looked at. */
export default function World() {
  const stage = useRef<THREE.Group>(null)
  return (
    <group visible={false}>
      <group ref={stage}>
        <Suspense fallback={null}>
          <Earthbound>
            <Footprints />
            <Lake />
            <group name="signpost">
              <Signpost />
            </group>
            <Snowmen />
            <SledgeRide />
            <Snowballs />
            <HiddenLights />
            <WorldSound />
            {PLACES_ON_STAGE.map(([id, Part]) => (
              <group key={id} name={id}>
                <Part />
              </group>
            ))}
          </Earthbound>
          <CurtainUp stage={stage} />
        </Suspense>
      </group>
    </group>
  )
}

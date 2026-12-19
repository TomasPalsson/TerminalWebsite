'use client'

import React, { useEffect, useMemo, useState } from 'react'
import { createPortal, useFrame, useThree } from '@react-three/fiber'
import { useGLTF } from '@react-three/drei'
import * as THREE from 'three'
import { Glow } from '../room/Glow'
import { ROOM } from '../exhibits'
import { sceneStore } from '../sceneStore'
import { Touchable } from '../touch/Touchable'
import { enterArena, loadArena, setArenaCamera, stepThrough } from './enter'
import { GATE, ROOM_TO_ARENA } from './gate'
import { Stage } from './Stage'
import { ARENA_MODELS } from './swarmModels'
import { WINDOW_FRAG, WINDOW_VERT } from './portalShaders'

const GREEN = '#22c55e'
/** Metres in front of the doorway at which a walk counts as stepping through */
const STEP_THROUGH = 0.4
/** The arena behind the doorway is drawn at this share of the screen's resolution */
const VIEW_SCALE = 0.75
const TOUCH = { label: 'Portal · walk through into ROOT ACCESS', act: () => void enterArena() }
const BAR = 0.05
/** Shared clock for the doorway's shimmer */
const time = { value: 0 }

/** The word over the doorway, painted once */
function makeLabel(): THREE.CanvasTexture {
  const c = document.createElement('canvas')
  c.width = 512
  c.height = 96
  const g = c.getContext('2d')
  if (g) {
    g.font = 'bold 56px monospace'
    g.textAlign = 'center'
    g.textBaseline = 'middle'
    g.shadowColor = GREEN
    g.shadowBlur = 18
    g.fillStyle = GREEN
    g.fillText('ROOT ACCESS', 256, 48)
  }
  const tex = new THREE.CanvasTexture(c)
  tex.colorSpace = THREE.SRGBColorSpace
  return tex
}

/**
 * The arena seen through the doorway. A second camera stands in the arena exactly where the room's camera would be
 * if the doorway joined the two places, and its picture is laid onto the doorway pixel for pixel: the way Hyperion's
 * farcasters look, a door you can see the other world through and just walk into.
 */
function useGateView() {
  const [scene] = useState(() => new THREE.Scene())
  const [eye] = useState(() => {
    const c = new THREE.PerspectiveCamera()
    c.matrixAutoUpdate = false
    return c
  })
  const target = useMemo(() => new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType }), [])
  const uniforms = useMemo(
    () => ({
      uView: { value: target.texture },
      uRes: { value: new THREE.Vector2(1, 1) },
      uSize: { value: new THREE.Vector2(GATE.width, GATE.height) },
      uTime: time,
      uColor: { value: new THREE.Color(GREEN) },
    }),
    [target],
  )
  useEffect(() => () => target.dispose(), [target])
  useFrame(({ clock }) => {
    time.value = clock.getElapsedTime()
  })

  /** Runs just before the doorway is drawn, so only when it is on screen, and with this frame's camera */
  const draw = (gl: THREE.WebGLRenderer, camera: THREE.Camera) => {
    const lens = camera as THREE.PerspectiveCamera
    const into = gl.getRenderTarget()
    const res = into ? uniforms.uRes.value.set(into.width, into.height) : gl.getDrawingBufferSize(uniforms.uRes.value)
    const w = Math.max(1, Math.round(res.x * VIEW_SCALE))
    const h = Math.max(1, Math.round(res.y * VIEW_SCALE))
    if (target.width !== w || target.height !== h) target.setSize(w, h)
    eye.matrixWorld.multiplyMatrices(ROOM_TO_ARENA, lens.matrixWorld)
    eye.matrixWorldInverse.copy(eye.matrixWorld).invert()
    Object.assign(eye, { fov: lens.fov, aspect: lens.aspect, near: lens.near, far: 260 })
    eye.updateProjectionMatrix()
    gl.setRenderTarget(target)
    gl.clear()
    gl.render(scene, eye)
    gl.setRenderTarget(into)
  }
  return { scene, eye, uniforms, draw }
}

/** A doorway of green light on the nook's far wall: look through it into ROOT ACCESS, and walk in */
export function Portal() {
  const camera = useThree((s) => s.camera) as THREE.PerspectiveCamera
  const label = useMemo(() => makeLabel(), [])
  const view = useGateView()

  useEffect(() => {
    setArenaCamera(camera)
    // The headless bot walks the room with this (scripts/recheck/portalbot.mjs)
    if (location.search.includes('arenabot')) Object.assign(window, { __cam: camera, __scene: sceneStore })
    return () => setArenaCamera(null)
  }, [camera])
  useEffect(() => () => label.dispose(), [label])
  // Fetched early, so walking through never waits on a download
  useEffect(() => {
    void loadArena()
    useGLTF.preload(ARENA_MODELS, false)
  }, [])

  useFrame(() => {
    const s = sceneStore.getState()
    if (!s.walk || s.arena || s.travelling || s.place !== 'room') return
    const close = camera.position.x < GATE.x + STEP_THROUGH && Math.abs(camera.position.z - GATE.z) < GATE.width / 2 - 0.15
    if (close) stepThrough(camera)
  })

  const H = GATE.height
  return (
    <group position={[GATE.x + 0.01, ROOM.floorY, GATE.z]} rotation={[0, Math.PI / 2, 0]}>
      {createPortal(<Stage />, view.scene, { camera: view.eye })}
      <mesh position={[0, H / 2, 0]} raycast={() => null} onBeforeRender={(gl, _scene, cam) => view.draw(gl, cam)}>
        <planeGeometry args={[GATE.width, H]} />
        <shaderMaterial vertexShader={WINDOW_VERT} fragmentShader={WINDOW_FRAG} uniforms={view.uniforms} />
      </mesh>
      {[-1, 1].map((side) => (
        <mesh key={side} position={[side * (GATE.width / 2 + BAR / 2), H / 2, 0.02]} raycast={() => null}>
          <boxGeometry args={[BAR, H + BAR, BAR]} />
          <meshBasicMaterial color={GREEN} toneMapped={false} />
        </mesh>
      ))}
      <mesh position={[0, H + BAR / 2, 0.02]} raycast={() => null}>
        <boxGeometry args={[GATE.width + BAR * 2, BAR, BAR]} />
        <meshBasicMaterial color={GREEN} toneMapped={false} />
      </mesh>
      <Glow at={[0, 0.005, 0.8]} size={[2.4, 1.8]} color={GREEN} turn={[-Math.PI / 2, 0, 0]} level={0.3} />
      <pointLight position={[0, 1.4, 0.6]} color={GREEN} intensity={0.8} distance={2.5} decay={1.5} />
      <sprite position={[0, H + 0.3, 0.05]} scale={[1.3, 0.244, 1]} raycast={() => null}>
        <spriteMaterial map={label} transparent depthWrite={false} toneMapped={false} />
      </sprite>
      <group position={[0, H / 2, 0]}>
        <Touchable touch={TOUCH} size={[GATE.width + 0.2, H, 0.3]} />
      </group>
    </group>
  )
}

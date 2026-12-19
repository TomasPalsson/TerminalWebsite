'use client'

import React, { useEffect, useRef } from 'react'
import { OrbitControls } from '@react-three/drei'
import { useFrame, useThree, type RootState } from '@react-three/fiber'
import * as THREE from 'three'
import type { CameraConfig } from '../../types/terminal3d'
import { screenScroll } from './screenScroll'
import { sceneStore, useSceneStore } from './sceneStore'

/** Opening shot: from the back of the room, down over the desk and into the screen */
const INTRO_PATH = new THREE.CatmullRomCurve3([
  new THREE.Vector3(-1.5, 1.35, 4.5),
  new THREE.Vector3(-1.1, 1.15, 3.1),
  new THREE.Vector3(0.25, 0.85, 2.0),
])
const INTRO_TARGET = new THREE.Vector3(0, 0.75, -0.8)
const INTRO_SECONDS = 5.5

const easeInOut = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2)
type Controls = React.ComponentRef<typeof OrbitControls>

let motionQuery: MediaQueryList | null = null
/** Asked every frame, so the query object is created once */
export const prefersReducedMotion = () => {
  motionQuery ??= matchMedia('(prefers-reduced-motion: reduce)')
  return motionQuery.matches
}

/** Flies the opening shot once `ready`, then hands over; any click, scroll or camera command skips it */
function useIntro(ready: boolean, config: CameraConfig, controls: React.RefObject<Controls | null>) {
  const progress = useRef(0)
  const done = useRef(false)
  const path = useRef<THREE.CatmullRomCurve3 | null>(null)
  const landing = useRef(new THREE.Vector3())
  const startNonce = useRef(sceneStore.getState().cameraNonce)

  const step = (camera: THREE.Camera, delta: number): boolean => {
    if (done.current || !controls.current) return false
    const state = sceneStore.getState()
    if (prefersReducedMotion() || state.walk || state.film || state.cameraNonce !== startNonce.current) {
      done.current = true
      return false
    }
    path.current ??= new THREE.CatmullRomCurve3([...INTRO_PATH.points, new THREE.Vector3(...config.defaultPosition)])
    // A long first frame (shader compile) must not eat the start of the shot
    if (ready) progress.current = Math.min(1, progress.current + Math.min(delta, 0.05) / INTRO_SECONDS)
    const k = easeInOut(progress.current)
    path.current.getPoint(k, camera.position)
    controls.current.target.lerpVectors(INTRO_TARGET, landing.current.set(...config.target), k)
    camera.lookAt(controls.current.target)
    if (progress.current >= 1) done.current = true
    return true
  }

  const skip = () => {
    done.current = true
  }

  return { step, skip }
}

/** Smallest of the camera's life signs: leans toward the pointer and breathes a little */
const SWAY = { pointerX: 0.035, pointerY: 0.018, breath: 0.004 } as const

function useSway() {
  const offset = useRef(new THREE.Vector3())
  const pointer = useRef(new THREE.Vector2())

  // Before the controls update (they run at -1): take last frame's sway back out so it never accumulates
  useFrame(({ camera }) => {
    camera.position.sub(offset.current)
    offset.current.set(0, 0, 0)
  }, -2)

  return (state: RootState, delta: number, target: THREE.Vector3) => {
    if (prefersReducedMotion()) return
    const { camera, clock } = state
    pointer.current.lerp(state.pointer, 1 - Math.exp(-delta * 2.5))
    offset.current
      .set(pointer.current.x * SWAY.pointerX, pointer.current.y * SWAY.pointerY + Math.sin(clock.getElapsedTime() * 0.7) * SWAY.breath, 0)
      .applyQuaternion(camera.quaternion)
      .multiplyScalar(Math.min(1.5, camera.position.distanceTo(target)))
    camera.position.add(offset.current)
    camera.lookAt(target)
  }
}

const BASE_FOV = 42
/** The desk must stay in frame on a phone held upright, so narrow screens trade height for width */
const MIN_HORIZONTAL_FOV = 40

/** Vertical field of view in degrees for a screen of this aspect ratio */
export function fovFor(aspect: number): number {
  const needed = 2 * THREE.MathUtils.radToDeg(Math.atan(Math.tan(THREE.MathUtils.degToRad(MIN_HORIZONTAL_FOV / 2)) / aspect))
  return THREE.MathUtils.clamp(needed, BASE_FOV, 72)
}

function useResponsiveFov() {
  const aspect = useThree((s) => s.size.width / s.size.height)
  const get = useThree((s) => s.get)
  useEffect(() => {
    const camera = get().camera as THREE.PerspectiveCamera
    camera.fov = fovFor(aspect)
    camera.updateProjectionMatrix()
  }, [aspect, get])
}

/** Backs away from an exhibit until its full width fits a narrow screen; the window is meant to overflow */
function fitToScreen(flight: Flight, camera: THREE.PerspectiveCamera) {
  const { focusedExhibit, exhibits } = sceneStore.getState()
  const exhibit = exhibits.find((e) => e.id === focusedExhibit)
  if (!exhibit || exhibit.kind === 'window') return
  const halfWidth = Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)) * camera.aspect
  const needed = (exhibit.size[0] * 0.58) / halfWidth
  const away = flight.position.clone().sub(flight.target)
  if (away.length() < needed) flight.position.copy(flight.target).add(away.setLength(needed))
}

type Flight = { position: THREE.Vector3; target: THREE.Vector3 }

/** Eases camera and target toward the flight's goal; true once it has landed */
function stepFlight(flight: Flight, camera: THREE.Camera, target: THREE.Vector3, delta: number): boolean {
  const k = 1 - Math.exp(-delta * 3.2)
  camera.position.lerp(flight.position, k)
  target.lerp(flight.target, k)
  if (camera.position.distanceTo(flight.position) > 0.002 || target.distanceTo(flight.target) > 0.002) return false
  camera.position.copy(flight.position)
  target.copy(flight.target)
  return true
}

/** Double-click goes home; dragging or scrolling takes over from whatever the camera was doing */
function useCameraGestures(takeOver: () => void) {
  const gl = useThree((s) => s.gl)
  const latest = useRef(takeOver)
  useEffect(() => {
    latest.current = takeOver
  })
  useEffect(() => {
    const el = gl.domElement
    const reset = () => {
      // Clicking the screen means reading it, however fast
      if (!sceneStore.getState().walk && !screenScroll.hovered) sceneStore.setCamera('default')
    }
    const cancel = () => latest.current()
    el.addEventListener('dblclick', reset)
    el.addEventListener('pointerdown', cancel)
    el.addEventListener('wheel', cancel, { passive: true })
    return () => {
      el.removeEventListener('dblclick', reset)
      el.removeEventListener('pointerdown', cancel)
      el.removeEventListener('wheel', cancel)
    }
  }, [gl])
}

/** Orbit controls plus the opening shot, smooth fly-to for `scene cam …` / exhibits, auto-spin and parallax */
export default function CameraRig({ config, ready }: { config: CameraConfig; ready: boolean }) {
  const controlsRef = useRef<Controls>(null)
  const goal = useSceneStore((s) => s.cameraGoal)
  const nonce = useSceneStore((s) => s.cameraNonce)
  const spin = useSceneStore((s) => s.spin)
  // Walking and the film move the camera themselves
  const away = useSceneStore((s) => s.walk || s.film || s.arena || s.place === 'world')
  const get = useThree((s) => s.get)
  const intro = useIntro(ready, config, controlsRef)
  const sway = useSway()
  useResponsiveFov()
  const flight = useRef<Flight | null>(null)

  // A new goal, or leaving walk mode, starts a flight
  useEffect(() => {
    flight.current = away ? null : { position: new THREE.Vector3(...goal.position), target: new THREE.Vector3(...goal.target) }
    if (flight.current && sceneStore.getState().cameraPreset === null) fitToScreen(flight.current, get().camera as THREE.PerspectiveCamera)
  }, [goal, nonce, away, get])

  useCameraGestures(() => {
    intro.skip()
    flight.current = null
  })

  useFrame((state, delta) => {
    const controls = controlsRef.current
    if (!controls || away || intro.step(state.camera, delta)) return
    if (flight.current && stepFlight(flight.current, state.camera, controls.target, delta)) flight.current = null
    sway(state, delta, controls.target)
  })

  return (
    <OrbitControls
      ref={controlsRef}
      enabled={!away}
      target={config.target}
      minDistance={config.minDistance}
      maxDistance={config.maxDistance}
      minPolarAngle={config.minPolarAngle}
      maxPolarAngle={config.maxPolarAngle}
      autoRotate={spin && !away}
      autoRotateSpeed={0.6}
      zoomSpeed={0.35}
      rotateSpeed={0.7}
      enableDamping
      dampingFactor={0.08}
      enablePan={false}
      makeDefault
    />
  )
}

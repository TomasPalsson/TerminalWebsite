'use client'

import { Canvas, useFrame } from '@react-three/fiber'
import React, { Suspense, useMemo, useEffect, useRef, useSyncExternalStore } from 'react'
import * as THREE from 'three'
import { EffectComposer } from '@react-three/postprocessing'
import CRTEffects from './CRTEffects'
import AmbientEffects from './AmbientEffects'
import { DeskProps } from './DeskProps'
import { Room } from './RoomShell'
import { SceneLighting } from './SceneLighting'
import { Furniture } from './SceneModels'
import CameraRig from './CameraRig'
import CrtScreen from './CrtScreen'
import Computer from './room/Computer'
import Keyboard from './room/Keyboard'
import { DeskMat } from './room/DeskExtras'
import { Dressing } from './room/Dressing'
import { Cat } from './room/cat/Cat'
import { NightWindow } from './NightWindow'
import { LavaLamp } from './LavaLamp'
import { sceneStore, useSceneStore } from './sceneStore'
import { withWelcome } from './screenTexture'
import { useTerminalTexture } from './useTerminalTexture'
import { useContextRecovery } from './useContextRecovery'
import { useTouchDevice } from './useTouchDevice'
import { usePixelRatio } from './usePixelRatio'
import { QUALITY, slowerTier } from './quality'
import { buildExhibits, type Exhibit } from './exhibits'
import { CertExhibit, PaintedExhibit, ShelfExhibit, SignExhibit } from './RoomExhibits'
import { Duck } from './RoomCritters'
import { WallClock } from './RoomGadgets'
import { Confetti, Disco, FloatGroup, RoomLights, XRay } from './RoomEffects'
import WalkControls from './WalkControls'
import { loadWorld } from './world/place'
import { loadArena } from './arena/enter'
import { Portal } from './arena/Portal'
import { ThumbWalk } from './world/ThumbWalk'
import FilmRig from './FilmRig'
import { TouchWorld } from './touch/TouchWorld'
import { useProfile } from '../../hooks/useProfile'
import { DEFAULT_CAMERA_CONFIG } from '../../types/terminal3d'
import type { TerminalSceneProps, CameraConfig } from '../../types/terminal3d'

/** Only fetched by those who go through the door */
const World = React.lazy(loadWorld)
/** Only fetched by those who jack in */
const Arena = React.lazy(loadArena)

const subscribeNoop = () => () => {}

/** Seconds in a row below the tier's floor before it steps down */
const SLOW_SECONDS = 3
/** Not judged for this long after going through the door */
const GRACE_SECONDS = 5

/**
 * Publishes a smoothed frame rate to the scene store once a second, and lowers the quality if it stays low.
 * Only judges once `settled`: shader compiles during loading would condemn every machine.
 */
function FpsSampler({ settled }: { settled: boolean }) {
  const frames = useRef(0)
  const elapsed = useRef(0)
  const slow = useRef(0)
  const grace = useRef(0)
  useFrame((_, delta) => {
    // A hidden tab stops rendering, which is not the same as being slow
    if (delta > 5) return
    frames.current += 1
    elapsed.current += delta
    if (elapsed.current < 1) return
    const fps = Math.round(frames.current / elapsed.current)
    const { quality, travelling } = sceneStore.getState()
    // Building the world, or the room again, says nothing about how fast either of them runs
    grace.current = travelling ? GRACE_SECONDS : grace.current - 1
    slow.current = settled && grace.current <= 0 && fps < QUALITY[quality].minFps ? slow.current + 1 : 0
    const stepping = slow.current >= SLOW_SECONDS
    sceneStore.setState(stepping ? { fps, quality: slowerTier(quality, fps) } : { fps })
    if (stepping) slow.current = 0
    frames.current = 0
    elapsed.current = 0
  })
  return null
}

/** Picks the 3D component for an exhibit kind */
function ExhibitMesh({ exhibit }: { exhibit: Exhibit }) {
  switch (exhibit.kind) {
    case 'cert':
      return <CertExhibit exhibit={exhibit} />
    case 'sign':
      return <SignExhibit exhibit={exhibit} />
    case 'shelf':
      return <ShelfExhibit exhibit={exhibit} />
    case 'window':
      return <NightWindow exhibit={exhibit} />
    case 'clock':
      return <WallClock exhibit={exhibit} />
    case 'duck':
    case 'lava':
    case 'cat':
      // Desk residents live inside the FloatGroup so they can drift when gravity is off
      return null
    default:
      return <PaintedExhibit exhibit={exhibit} />
  }
}

/** Loads the profile once and publishes the room layout to the store */
function useRoomExhibits() {
  const { profile } = useProfile()
  const exhibits = useMemo(() => buildExhibits(profile), [profile])
  useEffect(() => {
    sceneStore.setState({ exhibits })
  }, [exhibits])
  return exhibits
}

/** Scene content rendered inside Canvas */
function SceneContent({
  screenTexture,
  enableEffects,
  cameraConfig,
  ready,
}: {
  screenTexture: THREE.Texture
  enableEffects: boolean
  cameraConfig: CameraConfig
  ready: boolean
}) {
  const power = useSceneStore((s) => s.power)
  const lampOn = useSceneStore((s) => s.lampOn)
  const props = useSceneStore((s) => s.props)
  const roomLights = useSceneStore((s) => s.roomLights)
  const party = useSceneStore((s) => s.party)
  const xray = useSceneStore((s) => s.xray)
  const tier = QUALITY[useSceneStore((s) => s.quality)]
  const touch = useTouchDevice()
  const exhibits = useRoomExhibits()
  const byId = (id: string) => exhibits.find((e) => e.id === id)
  const duck = byId('duck')
  const lava = byId('lava')
  const cat = byId('cat')
  const arena = useSceneStore((s) => s.arena)
  const indoors = useSceneStore((s) => s.place === 'room')

  return (
    <>
      <group visible={indoors && !arena}>
        <SceneLighting power={power} />
        <XRay enabled={xray}>
          <Room reflective={enableEffects && indoors} />
          <Computer power={power} />
          <Keyboard />
          {props && <DeskMat />}
          <CrtScreen texture={screenTexture} power={power} effects={enableEffects} />
          {/* Each piece appears when it has loaded, so a slow connection still gets a room */}
          <Suspense fallback={null}>
            {props && (
              <FloatGroup>
                <DeskProps lampOn={lampOn} />
                {duck && <Duck exhibit={duck} />}
                {lava && <LavaLamp exhibit={lava} />}
                {cat && (
                  // Already near the top of the picture: any higher and it floats out of it
                  <group userData={{ rise: 0.1 }}>
                    <Cat exhibit={cat} />
                  </group>
                )}
              </FloatGroup>
            )}
          </Suspense>
          <Suspense fallback={null}>
            {exhibits.map((exhibit) => (
              <ExhibitMesh key={exhibit.id} exhibit={exhibit} />
            ))}
          </Suspense>
          <Suspense fallback={null}>
            <Furniture corners={!touch} />
          </Suspense>
          <Dressing touch={touch} ready={ready} />
          <Suspense fallback={null}>
            <RoomLights on={roomLights} />
          </Suspense>
        </XRay>
        <Portal />
        <Disco on={party && indoors && !arena} />
      </group>
      {!indoors && (
        <Suspense fallback={null}>
          <World />
        </Suspense>
      )}
      {arena && (
        <Suspense fallback={null}>
          <Arena />
        </Suspense>
      )}
      <Confetti />
      <CameraRig config={cameraConfig} ready={ready} />
      <WalkControls />
      <FilmRig />
      <TouchWorld />
      <ThumbWalk />
      <AmbientEffects enabled showDust={enableEffects && indoors} lampOn={lampOn} />
      <FpsSampler settled={ready} />
      {enableEffects && tier.postprocessing && (
        <EffectComposer multisampling={tier.multisampling}>
          <CRTEffects enabled={enableEffects} />
        </EffectComposer>
      )}
    </>
  )
}

/** Shown when the browser refuses or drops the WebGL context; the button remounts the canvas */
function SceneFallback({ onRetry }: { onRetry: () => void }) {
  return (
    <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 bg-black">
      <span className="font-mono text-sm text-gray-400">This browser could not keep the 3D scene running.</span>
      <button
        onClick={onRetry}
        className="inline-flex items-center gap-2 px-4 py-2 font-mono text-sm transition rounded-sm text-terminal border border-terminal/40 hover:bg-terminal hover:text-black"
      >
        Reload scene
      </button>
      <a href="/terminal" className="font-mono text-xs text-gray-600 hover:text-terminal transition">
        or use the 2D terminal
      </a>
    </div>
  )
}

type BoundaryProps = { children: React.ReactNode; onError: () => void }

/** Catches renderer construction errors (e.g. a context the browser has already lost) */
class SceneErrorBoundary extends React.Component<BoundaryProps, { failed: boolean }> {
  state = { failed: false }

  static getDerivedStateFromError() {
    return { failed: true }
  }

  componentDidCatch() {
    this.props.onError()
  }

  render() {
    return this.state.failed ? null : this.props.children
  }
}

/**
 * Main 3D scene component with terminal rendering
 */
export default function TerminalScene({ buffer, live, enableEffects, ready = true, cameraConfig: customConfig }: TerminalSceneProps) {
  // Wait for client-side mount before rendering Canvas
  const mounted = useSyncExternalStore(subscribeNoop, () => true, () => false)
  const power = useSceneStore((s) => s.power)
  const screensaver = useSceneStore((s) => s.screensaver)
  const touch = useTouchDevice()
  const lines = useMemo(() => withWelcome(buffer, touch).slice(0, -1), [buffer, touch])
  const screenTexture = useTerminalTexture(lines, live, power, screensaver)
  const quality = useSceneStore((s) => s.quality)
  const pixelRatio = usePixelRatio(quality)
  const cameraConfig = { ...DEFAULT_CAMERA_CONFIG, ...customConfig }
  const { generation, lost, retry, markLost, handleCreated } = useContextRecovery()

  if (!mounted) {
    return (
      <div className="absolute inset-0 flex items-center justify-center bg-black">
        <span className="font-mono text-terminal animate-pulse">Initializing WebGL...</span>
      </div>
    )
  }

  if (lost) return <SceneFallback onRetry={retry} />

  return (
    <SceneErrorBoundary key={generation} onError={markLost}>
      <Canvas
        className="absolute inset-0"
        camera={{ position: cameraConfig.defaultPosition, fov: 42, near: 0.05, far: 40 }}
        gl={{ antialias: true, alpha: false, powerPreference: 'high-performance' }}
        dpr={pixelRatio}
        shadows={QUALITY[quality].shadows}
        onCreated={(state) => {
          // Asking after every shader makes the browser wait for each in turn
          if (process.env.NODE_ENV === 'production') state.gl.debug.checkShaderErrors = false
          handleCreated(state)
        }}
      >
        <color attach="background" args={['#030405']} />
        <fog attach="fog" args={['#05070a', 7, 16]} />
        <SceneContent screenTexture={screenTexture} enableEffects={enableEffects} cameraConfig={cameraConfig} ready={ready} />
      </Canvas>
    </SceneErrorBoundary>
  )
}

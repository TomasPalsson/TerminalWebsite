'use client'

import React, { useState, useEffect } from 'react'
import { Monitor } from 'lucide-react'
import TerminalHandler from '../TerminalHandler'
import { KeyPressProvider } from '../../context/KeypressedContext'
import useKeyClick from '../../hooks/useKeyClick'
import TerminalScene from './TerminalScene'
import BootSequence from './BootSequence'
import { IDLE_LINE, type LiveLine } from './liveLine'
import { screenScroll, scrollScreen } from './screenScroll'
import { sceneStore, useSceneStore, type CameraPreset } from './sceneStore'
import { releaseFocus } from './releaseFocus'
import { ExhibitCard, WalkHud } from './ExhibitOverlay'
import { FilmOverlay } from './FilmOverlay'
import { GameOverlay } from './GameOverlay'
import { RoomSound } from './RoomSound'
import { TouchOverlay } from './touch/TouchOverlay'
import { WorldOverlay } from './world/WorldOverlay'
import { SceneToolbar } from './SceneToolbar'
import { SceneStatusBar } from './SceneStatusBar'
import { TouchControls } from './TouchControls'
import { useSceneBoot } from './useSceneBoot'
import { useTooSlow } from './useTooSlow'
import { useTouchDevice } from './useTouchDevice'

/** Covers the scene until its assets are in */
function LoadingOverlay({ progress }: { progress: number }) {
  return (
    <div className="absolute inset-0 z-40 flex items-center justify-center bg-black">
      <div className="flex flex-col items-center gap-3">
        <div className="w-10 h-10 rounded-xl bg-terminal/10 border border-terminal/30 flex items-center justify-center animate-pulse">
          <Monitor size={20} className="text-terminal" />
        </div>
        <span className="font-mono text-xs text-gray-500">Loading 3D scene… {Math.round(progress)}%</span>
      </div>
    </div>
  )
}

/** Offered once the lightest setting still crawls, e.g. without any graphics card */
function SlowHint() {
  const tooSlow = useTooSlow()
  const touch = useTouchDevice()
  // Outdoors the top row is the lights, the map and the way back to the terminal, and under it what the terminal says;
  // with a mouse the link sits low in the middle, over nothing that is played
  const outdoors = useSceneStore((s) => s.place === 'world')
  // The map would lie under it
  const map = useSceneStore((s) => s.map && s.place === 'world')
  // On a phone outdoors the low middle is where the left thumb starts the stick: the top row offers it instead
  if (!tooSlow || map || (touch && outdoors)) return null
  return (
    <a
      href="/terminal"
      className={`absolute z-20 px-3 py-1.5 font-mono text-xs whitespace-nowrap rounded-sm bg-black/80 border border-terminal/50 text-terminal transition hover:bg-terminal hover:text-black ${outdoors ? 'bottom-14 left-1/2 -translate-x-1/2' : 'right-3 top-3'}`}
    >
      Running slowly? Open the 2D terminal
    </a>
  )
}

/** Views that typing may leave; the others were asked for */
const LEANABLE: (CameraPreset | null)[] = [null, 'default', 'close']

/** Typing leans in to the screen; a `scene` command leans back out, since what it changes is the room */
function useTypingLean(text: string) {
  useEffect(() => {
    const { walk, film, game, cameraPreset } = sceneStore.getState()
    if (!text || walk || film || game || !LEANABLE.includes(cameraPreset)) return
    const view = /^scene /.test(text) ? 'default' : 'close'
    if (cameraPreset !== view) sceneStore.setCamera(view)
  }, [text])
}

const PAGE_ROWS = 10

/** Wheel over the screen, or Page Up and Page Down, read back through the output */
function useScreenScrolling() {
  useEffect(() => {
    const onWheel = (e: WheelEvent) => {
      if (!screenScroll.hovered || screenScroll.hidden === 0) return
      // Otherwise the room would zoom at the same time
      e.preventDefault()
      e.stopPropagation()
      scrollScreen(-Math.sign(e.deltaY) * Math.max(1, Math.round(Math.abs(e.deltaY) / 50)))
    }
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'PageUp' && e.key !== 'PageDown') return
      if (scrollScreen(e.key === 'PageUp' ? PAGE_ROWS : -PAGE_ROWS)) e.preventDefault()
    }
    window.addEventListener('wheel', onWheel, { capture: true, passive: false })
    window.addEventListener('keydown', onKey)
    return () => {
      window.removeEventListener('wheel', onWheel, { capture: true })
      window.removeEventListener('keydown', onKey)
    }
  }, [])
}

/**
 * Main 3D Terminal Canvas component
 * Orchestrates the retro computing experience with toolbar, status bar, and scene
 */
export default function TerminalCanvas() {
  const effects = useSceneStore((s) => s.effects)
  const sound = useSceneStore((s) => s.sound)
  const touch = useTouchDevice()
  // A phone held sideways is too short for the bars and the world both: outside, the world gets the whole height.
  // The command line and the tour are put away outside on every phone: walking keys keep typing from the terminal
  // there, the tour flies round the room, and the HUD's own Terminal button is the way back in
  const outdoors = useSceneStore((s) => s.place === 'world' && s.walk)
  const bars = outdoors ? 'contents [@media(max-height:500px)]:hidden' : 'contents'
  const playClick = useKeyClick(sound)
  const [buffer, setBuffer] = useState<string[]>([])
  const boot = useSceneBoot()
  const [live, setLive] = useState<LiveLine>(IDLE_LINE)
  useTypingLean(live.text)
  useScreenScrolling()

  return (
    <KeyPressProvider onKeyPress={playClick} headless>
      <div className="flex flex-col h-[calc(100dvh-40px)] pt-2 bg-black text-white" onClick={releaseFocus}>
        <div className={bars}>
          <SceneToolbar />
        </div>
        <div className="flex-1 min-h-0 relative">
          {/* Headless terminal for buffer */}
          <TerminalHandler headless onBufferChange={setBuffer} onLiveChange={setLive} />
          <BootSequence onComplete={boot.onBootComplete} onStart={boot.onBootStart} skip={!effects} />
          {boot.loading && <LoadingOverlay progress={boot.progress} />}
          <TerminalScene buffer={buffer} live={live} enableEffects={effects} ready={boot.ready} />
          <WalkHud />
          <ExhibitCard />
          <FilmOverlay />
          <GameOverlay />
          <TouchOverlay />
          <WorldOverlay />
          <RoomSound />
          <SlowHint />
        </div>
        <div className={bars}>
          {touch && !outdoors && <TouchControls />}
          <SceneStatusBar />
        </div>
      </div>
    </KeyPressProvider>
  )
}

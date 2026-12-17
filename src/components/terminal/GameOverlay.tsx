'use client'

import React, { useEffect } from 'react'
import { ArrowDown, ArrowLeft, ArrowRight, ArrowUp, Gamepad2 } from 'lucide-react'
import { findGame } from './games'
import { FIELD, type Button } from './games/game'
import { leaveTelevision, pad, sitAtTelevision } from './games/pad'
import { sceneStore, useSceneStore } from './sceneStore'
import { useTouchDevice } from './useTouchDevice'

const KEYS: Record<string, Button> = {
  ArrowUp: 'up', KeyW: 'up',
  ArrowDown: 'down', KeyS: 'down',
  ArrowLeft: 'left', KeyA: 'left',
  ArrowRight: 'right', KeyD: 'right',
  Space: 'a', Enter: 'a',
}

/** Where the picture sits in the window, so things in a game stay under the pointer (see televisionView) */
const PICTURE = { middle: 0.508, height: 0.695, aspect: 1.3 } as const

/** Out of a game to the menu, out of the menu to the terminal */
const back = () => (sceneStore.getState().gameId ? sitAtTelevision('menu') : leaveTelevision())

/** Keys go to the game, not the terminal, until the television is left */
function useGameKeys(playing: boolean) {
  useEffect(() => {
    if (!playing) return
    const onDown = (e: KeyboardEvent) => {
      if (e.ctrlKey || e.metaKey || /^F\d/.test(e.key)) return
      e.stopImmediatePropagation()
      e.preventDefault()
      if (e.code === 'Escape' || e.code === 'KeyQ') back()
      else if (KEYS[e.code]) pad.press(KEYS[e.code])
    }
    const onUp = (e: KeyboardEvent) => {
      if (KEYS[e.code]) pad.release(KEYS[e.code])
    }
    const letGo = () => pad.clear()
    window.addEventListener('keydown', onDown, true)
    window.addEventListener('keyup', onUp, true)
    window.addEventListener('blur', letGo)
    return () => {
      window.removeEventListener('keydown', onDown, true)
      window.removeEventListener('keyup', onUp, true)
      window.removeEventListener('blur', letGo)
    }
  }, [playing])
}

const PAD_BUTTON = 'pointer-events-auto touch-none select-none flex items-center justify-center w-14 h-14 rounded-sm bg-black/70 border border-terminal/50 text-terminal active:bg-terminal active:text-black transition'

/** One button of the on-screen gamepad */
function Press({ button, className = '', children }: { button: Button; className?: string; children: React.ReactNode }) {
  // The overlay underneath takes every other touch as pointing at the picture
  const release = (e: React.PointerEvent) => {
    e.stopPropagation()
    pad.release(button)
  }
  return (
    <button
      aria-label={button}
      className={`${PAD_BUTTON} ${className}`}
      onPointerDown={(e) => {
        e.stopPropagation()
        pad.press(button)
      }}
      onPointerMove={(e) => e.stopPropagation()}
      onPointerUp={release}
      onPointerLeave={release}
      onPointerCancel={release}
    >
      {children}
    </button>
  )
}

function TouchPad() {
  return (
    <div className="absolute inset-x-3 bottom-20 flex items-end justify-between pointer-events-none">
      <div className="grid grid-cols-3 gap-1">
        <Press button="up" className="col-start-2"><ArrowUp size={20} /></Press>
        <Press button="left" className="col-start-1 row-start-2"><ArrowLeft size={20} /></Press>
        <Press button="down" className="col-start-2 row-start-2"><ArrowDown size={20} /></Press>
        <Press button="right" className="col-start-3 row-start-2"><ArrowRight size={20} /></Press>
      </div>
      <Press button="a" className="w-20 h-20 rounded-full font-mono text-lg">A</Press>
    </div>
  )
}

function onPointer(e: React.PointerEvent<HTMLDivElement>) {
  const box = e.currentTarget.getBoundingClientRect()
  const height = box.height * PICTURE.height
  const x = (e.clientX - box.left - box.width / 2) / (height * PICTURE.aspect) + 0.5
  const y = (e.clientY - box.top - box.height * PICTURE.middle) / height + 0.5
  if (e.type === 'pointerdown') pad.press('a', true)
  if (e.type === 'pointerup' || e.type === 'pointercancel') pad.release('a')
  pad.point(x * FIELD.w, y * FIELD.h, e.buttons > 0)
}

/** Controls for the television; the games themselves are on its screen */
export function GameOverlay() {
  const playing = useSceneStore((s) => s.game)
  const game = useSceneStore((s) => (s.gameId ? findGame(s.gameId) : undefined))
  const touch = useTouchDevice()
  useGameKeys(playing)
  if (!playing) return null
  return (
    <div className="absolute inset-0 z-30 touch-none" onPointerMove={onPointer} onPointerDown={onPointer} onPointerUp={onPointer} onPointerCancel={onPointer}>
      {touch && <TouchPad />}
      <div className="absolute inset-x-0 bottom-3 flex items-center justify-center gap-3 px-3 pointer-events-none">
        <span className="px-3 py-1.5 font-mono text-xs text-gray-300 bg-black/80 border border-neutral-800 rounded-full">
          <Gamepad2 size={12} className="inline mr-2 text-terminal" />
          {game ? `${game.title} · ${game.hint}` : touch ? 'Tap a game' : 'Arrows or mouse to pick'}
        </span>
        <button
          onClick={back}
          onPointerDown={(e) => e.stopPropagation()}
          className="pointer-events-auto inline-flex items-center gap-2 whitespace-nowrap px-4 py-2 font-mono text-sm transition rounded-sm bg-black/80 border border-terminal/50 text-terminal hover:bg-terminal hover:text-black"
        >
          {game ? 'Games' : touch ? 'Terminal' : 'Back to the terminal'}
          {!touch && ' (Q)'}
        </button>
      </div>
    </div>
  )
}

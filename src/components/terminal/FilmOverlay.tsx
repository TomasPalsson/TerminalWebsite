'use client'

import React, { useEffect } from 'react'
import { OUTDOOR_SHOTS, SHOTS } from './film'
import { filmCurtain } from './FilmRig'
import { sceneStore, useSceneStore } from './sceneStore'
import { useTouchDevice } from './useTouchDevice'

const leave = () => sceneStore.setCamera('default')

/** Letterbox, caption and cuts; any key or click ends the film */
export function FilmOverlay() {
  const film = useSceneStore((s) => s.film)
  const touch = useTouchDevice()
  const shot = useSceneStore((s) => s.filmShot)

  useEffect(() => {
    if (!film) return
    const onKey = (e: KeyboardEvent) => {
      // The Enter that started it may still be held down; browser shortcuts stay the browser's
      if (e.repeat || e.ctrlKey || e.metaKey || e.altKey || /^F\d/.test(e.key)) return
      e.stopImmediatePropagation()
      e.preventDefault()
      leave()
    }
    window.addEventListener('keydown', onKey, true)
    return () => window.removeEventListener('keydown', onKey, true)
  }, [film])

  if (!film) return null
  const caption = [...SHOTS, ...OUTDOOR_SHOTS].find((s) => s.id === shot)?.caption
  return (
    <div className="absolute inset-0 z-30 cursor-pointer" onClick={leave}>
      <div className="absolute inset-x-0 top-0 h-[8%] bg-black" />
      <div className="absolute inset-x-0 bottom-0 h-[8%] bg-black" />
      <p className="absolute left-6 sm:left-10 bottom-[12%] font-mono text-sm sm:text-base text-white drop-shadow-lg">
        <span className="text-terminal">$ </span>
        {caption}
      </p>
      <div ref={filmCurtain} className="absolute inset-0 bg-black" />
      <p className="absolute right-6 bottom-0 h-[8%] flex items-center font-mono text-[10px] text-gray-500">{touch ? 'tap' : 'any key'} to leave</p>
    </div>
  )
}

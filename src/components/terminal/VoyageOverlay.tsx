'use client'

import React, { useEffect } from 'react'
import { useSceneStore } from './sceneStore'
import { useTouchDevice } from './useTouchDevice'
import { endVoyage } from './world/voyage'

/** Letterbox and captions for the rocket trip; any key or click flies home */
export function VoyageOverlay() {
  const voyage = useSceneStore((s) => s.voyage)
  const caption = useSceneStore((s) => s.voyageCaption)
  const touch = useTouchDevice()

  useEffect(() => {
    if (!voyage) return
    const onKey = (e: KeyboardEvent) => {
      if (e.repeat || e.ctrlKey || e.metaKey || e.altKey || /^F\d/.test(e.key)) return
      e.stopImmediatePropagation()
      e.preventDefault()
      endVoyage()
    }
    window.addEventListener('keydown', onKey, true)
    return () => window.removeEventListener('keydown', onKey, true)
  }, [voyage])

  if (!voyage) return null
  return (
    <div className="absolute inset-0 z-30 cursor-pointer" onClick={endVoyage}>
      <div className="absolute inset-x-0 top-0 h-[8%] bg-black" />
      <div className="absolute inset-x-0 bottom-0 h-[8%] bg-black" />
      {caption && (
        <p key={caption} className="absolute left-6 sm:left-10 bottom-[12%] font-mono text-sm sm:text-lg text-white drop-shadow-lg">
          <span className="text-terminal">$ </span>
          {caption}
        </p>
      )}
      <p className="absolute right-6 bottom-0 h-[8%] flex items-center font-mono text-[10px] text-gray-500">{touch ? 'tap' : 'any key'} to fly home</p>
    </div>
  )
}

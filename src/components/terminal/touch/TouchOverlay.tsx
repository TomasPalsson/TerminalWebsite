'use client'

import React, { useEffect, useRef } from 'react'
import { Download, X } from 'lucide-react'
import { sceneStore, useSceneStore } from '../sceneStore'
import { useTouchDevice } from '../useTouchDevice'

/** Name of the thing under the pointer, beside it */
function PointerLabel() {
  const label = useSceneStore((s) => (s.walk || s.film || s.game ? null : s.pointedAt))
  const touch = useTouchDevice()
  const tag = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const onMove = (e: PointerEvent) => {
      // Straight to the element: it moves far more often than anything needs to render
      const box = tag.current?.parentElement?.getBoundingClientRect()
      if (!tag.current || !box) return
      const left = e.clientX - box.left
      const flip = left > box.width - 260
      tag.current.style.transform = `translate(${left + (flip ? -16 : 16)}px, ${e.clientY - box.top + 18}px)${flip ? ' translateX(-100%)' : ''}`
    }
    window.addEventListener('pointermove', onMove)
    return () => window.removeEventListener('pointermove', onMove)
  }, [])
  return (
    <div
      ref={tag}
      className={`absolute left-0 top-0 z-20 pointer-events-none px-2 py-1 font-mono text-xs whitespace-nowrap bg-black/85 border border-terminal/50 rounded-sm text-white transition-opacity ${label && !touch ? 'opacity-100' : 'opacity-0'}`}
    >
      {label}
    </div>
  )
}

const close = () => sceneStore.setState({ photo: null })

/** The print from the last photo, to keep or throw away */
function Photo() {
  const photo = useSceneStore((s) => s.photo)
  useEffect(() => {
    if (!photo) return
    const timer = setTimeout(close, 9000)
    return () => clearTimeout(timer)
  }, [photo])
  if (!photo) return null
  return (
    <React.Fragment key={photo.length}>
      <div className="absolute inset-0 z-40 bg-white opacity-0 pointer-events-none animate-flash" />
      <figure className="absolute right-4 top-4 z-30 w-56 sm:w-72 p-3 pb-2 bg-neutral-100 rounded-sm shadow-lg rotate-3">
        <div className="w-full aspect-[9/7] bg-cover bg-center" ref={(el) => el?.style.setProperty('background-image', `url(${photo})`)} role="img" aria-label="Photo of the room" />
        <figcaption className="flex items-center justify-between pt-2 font-mono text-xs text-neutral-700">
          Kópavogur, tonight
          <span className="flex gap-1">
            <a href={photo} download="norðurljós.jpg" className="p-1 transition hover:text-black" aria-label="Save photo"><Download size={14} /></a>
            <button onClick={close} className="p-1 transition hover:text-black" aria-label="Close photo"><X size={14} /></button>
          </span>
        </figcaption>
      </figure>
    </React.Fragment>
  )
}

export function TouchOverlay() {
  return (
    <>
      <PointerLabel />
      <Photo />
    </>
  )
}

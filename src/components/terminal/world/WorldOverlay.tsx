'use client'

import React, { useEffect, useRef, useState } from 'react'
import { sceneStore, useSceneStore } from '../sceneStore'
import { arrival, loadWorld, travel } from './place'
import { whereabouts } from './whereabouts'
import { WorldHud } from './WorldHud'

/** Esc outdoors means the terminal: the walk ends, and the world with it */
function useHomecoming() {
  const stranded = useSceneStore((s) => s.place === 'world' && !s.walk && !s.film && !s.travelling)
  const onFoot = useSceneStore((s) => s.place === 'world' && s.walk)
  const walked = useRef(false)
  useEffect(() => {
    if (onFoot) walked.current = true
  }, [onFoot])
  useEffect(() => {
    if (!stranded) return
    // Next time out, carry on from here; the film's last view is nobody's place to stand
    arrival.resume = walked.current ? { ...whereabouts } : null
    walked.current = false
    arrival.throughDoor = false
    void travel('room', false)
  }, [stranded])
}

/** Getting up to walk is the hint that the door may be next */
function useHeadStart() {
  const walk = useSceneStore((s) => s.walk)
  useEffect(() => {
    if (walk) void loadWorld()
  }, [walk])
}

/** True once it has been dark for longer than a blink */
function useSlow(dark: boolean): boolean {
  const [slow, setSlow] = useState(false)
  useEffect(() => {
    if (!dark) return
    const timer = setTimeout(() => setSlow(true), 900)
    return () => {
      clearTimeout(timer)
      setSlow(false)
    }
  }, [dark])
  return slow
}

/** The dark between indoors and out */
export function WorldOverlay() {
  const dark = useSceneStore((s) => s.travelling || (s.place === 'world' && !s.walk && !s.film))
  const slow = useSlow(dark)
  useHomecoming()
  useHeadStart()
  return (
    <>
      <WorldHud />
      <div className={`absolute inset-0 z-30 bg-black pointer-events-none transition-opacity duration-500 ${dark ? 'opacity-100' : 'opacity-0'}`}>
        {slow && <p className="flex items-center justify-center h-full font-mono text-sm text-gray-500 animate-pulse">putting your boots on…</p>}
      </div>
    </>
  )
}

/** For the toolbar and the command line: outside from wherever you are */
export function goOutside() {
  if (sceneStore.getState().place === 'room') void travel('world')
}

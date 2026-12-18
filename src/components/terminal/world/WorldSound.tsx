'use client'

import { useEffect, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import { useSceneStore } from '../sceneStore'
import { listenAhead } from './earshot'
import { SEA_LEVEL, shoreAt } from './terrain'
import { setLayer, setScore, startWorldAudio } from './worldAudio'
import { worldUniforms } from './worldUniforms'

/** Seconds between looks at which recordings the walker may soon hear */
const LISTEN_EVERY = 1

/** Wind, the sea when it is near, and the music; and has the recordings of whatever is near fetched */
export function WorldSound() {
  const sound = useSceneStore((s) => s.sound)
  useEffect(() => (sound ? startWorldAudio() : undefined), [sound])
  // The orchestra has the film and the storm to itself
  const orchestra = useSceneStore((s) => s.storm || s.film)
  const hushed = useRef(false)
  useEffect(() => {
    // Left alone until then, or it would cut the music's slow fade in short
    if (orchestra || hushed.current) setScore(!orchestra)
    hushed.current = orchestra
  }, [orchestra])
  const wait = useRef(0)
  const listen = useRef(0)
  useFrame(({ camera }, delta) => {
    wait.current -= delta
    listen.current -= delta
    if (!sound || wait.current > 0) return
    wait.current = 0.12
    const t = worldUniforms.uTime.value
    const { x, y, z } = camera.position
    if (listen.current <= 0) {
      listen.current = LISTEN_EVERY
      listenAhead(x, z)
    }
    // High ground is windier, and it comes in gusts
    const height = Math.min(1, Math.max(0, (y - SEA_LEVEL - 5) / 20))
    const gust = Math.max(0, Math.sin(t * 0.23) * Math.sin(t * 0.071 + 1) + 0.3 * Math.sin(t * 0.9))
    setLayer('wind', 0.16 + height * 0.3 + gust * 0.12)
    setLayer('gusts', gust * (0.1 + height * 0.35))
    const shore = Math.max(0, 1 - Math.max(0, z - shoreAt(x)) / 26)
    // Waves come in, and draw back
    setLayer('sea', shore * shore * (0.16 + 0.22 * Math.pow(0.5 + 0.5 * Math.sin(t * 0.7), 2)))
  })
  return null
}

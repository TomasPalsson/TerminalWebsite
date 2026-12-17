'use client'

import { useSyncExternalStore } from 'react'
import { pixelRatioFor, type Quality } from './quality'

const subscribe = (onChange: () => void) => {
  window.addEventListener('resize', onChange)
  return () => window.removeEventListener('resize', onChange)
}

/** Pixel ratio for the canvas, following window size and quality */
export const usePixelRatio = (quality: Quality): number =>
  useSyncExternalStore(
    subscribe,
    () => pixelRatioFor(quality, { width: window.innerWidth, height: window.innerHeight }, window.devicePixelRatio),
    () => 1
  )

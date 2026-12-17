'use client'

import { useCallback, useEffect, useState } from 'react'
import { useProgress } from '@react-three/drei'
import { playPowerOn } from '../../utils/audio'
import { guessQuality, readRenderer } from './quality'
import { sceneStore } from './sceneStore'
import { isTouchDevice } from './useTouchDevice'

/** Boot sequence, asset loading and the starting quality for this device */
export function useSceneBoot() {
  const { progress } = useProgress()
  const [bootComplete, setBootComplete] = useState(false)
  const [loaderTimedOut, setLoaderTimedOut] = useState(false)

  useEffect(() => {
    sceneStore.setState({ quality: guessQuality({ renderer: readRenderer(), touch: isTouchDevice() }) })
  }, [])

  // The loader tracks real asset progress; the timeout is a safety net if the loading manager never reports
  useEffect(() => {
    const timer = setTimeout(() => setLoaderTimedOut(true), 8000)
    return () => clearTimeout(timer)
  }, [])

  const onBootComplete = useCallback(() => setBootComplete(true), [])
  const onBootStart = useCallback(() => {
    if (sceneStore.getState().sound) playPowerOn()
  }, [])

  const loading = progress < 100 && !loaderTimedOut
  return { progress, loading, ready: bootComplete && !loading, onBootStart, onBootComplete }
}

'use client'

import { useCallback, useState } from 'react'
import type * as THREE from 'three'
import { stepDown } from './quality'
import { sceneStore } from './sceneStore'

/**
 * Brings the scene back after the browser drops its WebGL context. That usually means the graphics card ran
 * out of memory, so each loss remounts lighter; it is only reported as `lost` once nothing lighter is left.
 * Key the Canvas on `generation` to get a fresh context.
 */
export function useContextRecovery() {
  const [generation, setGeneration] = useState(0)
  const [lost, setLost] = useState(false)

  const retry = useCallback(() => {
    setLost(false)
    setGeneration((g) => g + 1)
  }, [])

  const markLost = useCallback(() => {
    const { quality } = sceneStore.getState()
    if (quality === 'minimal') {
      setLost(true)
      return
    }
    // Halfway measures are not worth a second blackout
    sceneStore.setState({ quality: quality === 'high' ? 'low' : stepDown(quality) })
    setGeneration((g) => g + 1)
  }, [])

  const handleCreated = useCallback(
    ({ gl }: { gl: Pick<THREE.WebGLRenderer, 'domElement'> }) => {
      gl.domElement.addEventListener('webglcontextlost', () => {
        // An unmounted canvas drops its own context on purpose
        if (gl.domElement.isConnected) markLost()
      })
    },
    [markLost]
  )

  return { generation, lost, retry, markLost, handleCreated }
}

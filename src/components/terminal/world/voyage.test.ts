import * as THREE from 'three'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { sceneStore } from '../sceneStore'
import { endVoyage, trip } from './voyage'

describe('coming home from the moon', () => {
  afterEach(() => vi.useRealTimers())

  it('stands the walker up straight, whatever was up on the moon', () => {
    vi.useFakeTimers()
    const camera = new THREE.PerspectiveCamera()
    camera.up.set(0.6, 0.5, -0.62).normalize()
    trip.camera = camera
    sceneStore.setState({ voyage: 'space', travelling: false })
    endVoyage()
    vi.advanceTimersByTime(2000)
    const gaze = new THREE.Euler().setFromQuaternion(camera.quaternion, 'YXZ')
    expect(Math.abs(gaze.z)).toBeLessThan(1e-6)
    expect(camera.up.toArray()).toEqual([0, 1, 0])
    expect(sceneStore.getState().voyage).toBeNull()
  })
})

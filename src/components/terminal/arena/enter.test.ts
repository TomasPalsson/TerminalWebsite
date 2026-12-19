import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import * as THREE from 'three'
import { sceneStore, DEFAULT_SCENE_STATE } from '../sceneStore'
import { enterArena, leaveArena, setArenaCamera } from './enter'

// The real arena pulls in the whole scene; only the fetch matters here
vi.mock('./Arena', () => ({ default: () => null }))

const camera = new THREE.PerspectiveCamera(42)

// Loaded once for real, so under fake timers the fetch inside enterArena settles at once
beforeAll(() => import('./Arena'))

beforeEach(() => {
  vi.useFakeTimers()
  sceneStore.setState({ ...DEFAULT_SCENE_STATE, walk: true, film: true })
  camera.position.set(1, 2, 3)
  camera.quaternion.setFromEuler(new THREE.Euler(0.1, 0.7, 0))
  camera.fov = 42
  setArenaCamera(camera)
})

afterEach(() => {
  vi.useRealTimers()
  setArenaCamera(null)
})

describe('enterArena / leaveArena', () => {
  it('flips the flags in, and puts the camera back out', async () => {
    const want = { p: camera.position.clone(), q: camera.quaternion.clone() }
    const entering = enterArena()
    await vi.advanceTimersByTimeAsync(100)
    expect(sceneStore.getState().travelling).toBe(true)
    await vi.advanceTimersByTimeAsync(1000)
    await entering
    expect(sceneStore.getState()).toMatchObject({ arena: true, walk: false, film: false, game: false, travelling: false })

    camera.position.set(40, 5, -40)
    camera.fov = 90
    const leaving = leaveArena()
    await vi.advanceTimersByTimeAsync(1000)
    await leaving
    expect(sceneStore.getState()).toMatchObject({ arena: false, travelling: false })
    expect(camera.position.equals(want.p)).toBe(true)
    expect(camera.quaternion.equals(want.q)).toBe(true)
    expect(camera.fov).toBe(42)
  })

  it('is safe to call twice', async () => {
    void enterArena()
    void enterArena()
    await vi.advanceTimersByTimeAsync(2000)
    expect(sceneStore.getState().arena).toBe(true)
    void leaveArena()
    void leaveArena()
    await vi.advanceTimersByTimeAsync(2000)
    expect(sceneStore.getState().arena).toBe(false)
    await leaveArena()
    expect(sceneStore.getState().arena).toBe(false)
  })
})

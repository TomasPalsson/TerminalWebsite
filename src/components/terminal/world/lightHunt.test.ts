import { beforeEach, describe, expect, it, vi } from 'vitest'

vi.mock('../../../utils/roomFx', () => ({ playFx: vi.fn() }))
const { HIDDEN_LIGHTS, nearestLight, release } = await import('./lightHunt')
const { sceneStore } = await import('../sceneStore')
const { PLACES, SEA_LEVEL, groundAt, placeAt } = await import('./terrain')

describe('hidden lights', () => {
  beforeEach(() => {
    vi.useFakeTimers()
    localStorage.clear()
    sceneStore.resetForTests()
  })

  it('wait at every place, on dry land', () => {
    expect(HIDDEN_LIGHTS.map((l) => l.id).sort()).toEqual(Object.keys(PLACES).sort())
    HIDDEN_LIGHTS.forEach((l) => {
      expect(groundAt(l.x, l.z), l.id).toBeGreaterThan(SEA_LEVEL)
      expect(Math.hypot(l.x - PLACES[l.id as keyof typeof PLACES].x, l.z - PLACES[l.id as keyof typeof PLACES].z), l.id).toBeLessThan(13)
    })
    expect(placeAt(HIDDEN_LIGHTS[0].x, HIDDEN_LIGHTS[0].z)).toBe('cabin')
  })

  it('wake the sky when the last one goes home, and only then', () => {
    HIDDEN_LIGHTS.slice(1).forEach((l) => release(l.id))
    expect(sceneStore.getState().storm).toBe(false)
    release(HIDDEN_LIGHTS[0].id)
    release(HIDDEN_LIGHTS[0].id)
    expect(sceneStore.getState().storm).toBe(true)
    expect(sceneStore.getState().lights).toHaveLength(HIDDEN_LIGHTS.length)
    vi.advanceTimersByTime(200_000)
    expect(sceneStore.getState().storm).toBe(false)
  })

  it('know which is nearest', () => {
    const { x, z } = PLACES.lake
    expect(nearestLight(x, z, [])?.id).toBe('lake')
    expect(nearestLight(x, z, ['lake'])?.id).not.toBe('lake')
    expect(nearestLight(x, z, HIDDEN_LIGHTS.map((l) => l.id))).toBeNull()
  })
})

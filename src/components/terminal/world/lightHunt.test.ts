import { beforeEach, describe, expect, it, vi } from 'vitest'

vi.mock('./huntSound', () => ({ catchChime: vi.fn(), ping: vi.fn() }))
const { HIDDEN_LIGHTS, currentLights, huntSigns, layoutOf, liveHint, nearMiss, nearestLight, release, startOver } = await import('./lightHunt')
const { onIce } = await import('./ice')
const { huntNews, hush } = await import('./huntNews')
const { addHuntTime, forgetHuntRecord, huntRecord, noteThrow } = await import('./huntRecord')
const { SITE: GEYSER } = await import('./places/geyserLayout')
const { sceneStore } = await import('../sceneStore')
const { PLACES, SEA_LEVEL, groundAt, placeAt } = await import('./terrain')

describe('hidden lights', () => {
  beforeEach(() => {
    vi.useFakeTimers()
    localStorage.clear()
    sceneStore.resetForTests()
    forgetHuntRecord()
    hush()
  })

  it('wait at every place, on dry land; the farm’s in the geyser east of it', () => {
    expect(HIDDEN_LIGHTS.map((l) => l.id).sort()).toEqual(Object.keys(PLACES).sort())
    HIDDEN_LIGHTS.forEach((l) => {
      expect(groundAt(l.x, l.z), l.id).toBeGreaterThan(SEA_LEVEL)
      const [x, z] = l.id === 'farm' ? [GEYSER.x, GEYSER.z] : [PLACES[l.id as keyof typeof PLACES].x, PLACES[l.id as keyof typeof PLACES].z]
      expect(Math.hypot(l.x - x, l.z - z), l.id).toBeLessThan(13)
      expect(l.hint.length, l.id).toBeGreaterThan(5)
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

  it('hide: none shows itself from further off than a short walk, but the star and the first by the door', () => {
    HIDDEN_LIGHTS.filter((l) => !['telescope', 'cabin'].includes(l.id)).forEach((l) => expect(l.reveal, l.id).toBeLessThanOrEqual(22))
    const lake = HIDDEN_LIGHTS.find((l) => l.id === 'lake')!
    expect(onIce(lake.x, lake.z)).toBe(true)
  })

  it('say how far along the geyser and the ice are', () => {
    const farm = HIDDEN_LIGHTS.find((l) => l.id === 'farm')!
    huntSigns.geyserIn = 10
    expect(liveHint(farm)).toMatch(/rising/)
    huntSigns.geyserIn = 90
    expect(liveHint(farm)).toMatch(/wait by it/)
    const lake = HIDDEN_LIGHTS.find((l) => l.id === 'lake')!
    huntSigns.cracks = 0
    expect(liveHint(lake)).toMatch(/jump on it/)
    huntSigns.cracks = 1
    expect(liveHint(lake)).toMatch(/cracks/)
  })

  it('ask for closer after a narrow miss, for a while, and only of the light missed', () => {
    const lake = HIDDEN_LIGHTS.find((l) => l.id === 'lake')!
    const tree = HIDDEN_LIGHTS.find((l) => l.id === 'forest')!
    huntSigns.cracks = 1
    nearMiss('lake', 'throw')
    expect(liveHint(lake)).toMatch(/closer to the glow. throw/)
    expect(liveHint(tree)).toBe(tree.hint)
    nearMiss('forest', 'throw')
    expect(liveHint(tree)).toMatch(/closer to the glow/)
    expect(liveHint(lake)).toMatch(/cracks/)
    huntSigns.missed -= 10
    expect(liveHint(tree)).toBe(tree.hint)
  })

  it('know which is nearest', () => {
    const { x, z } = PLACES.lake
    expect(nearestLight(x, z, [])?.id).toBe('lake')
    expect(nearestLight(x, z, ['lake'])?.id).not.toBe('lake')
    expect(nearestLight(x, z, HIDDEN_LIGHTS.map((l) => l.id))).toBeNull()
  })

  it('have at most five to be won rather than walked up to, the first ones near the door all plain', () => {
    const won = HIDDEN_LIGHTS.filter((l) => l.challenge !== 'walk')
    expect(won.map((l) => l.challenge).sort()).toEqual(['geyser', 'ice', 'sledge', 'snowball', 'stars'])
    expect(won.length).toBeLessThanOrEqual(HIDDEN_LIGHTS.length / 2)
    for (const id of ['cabin', 'campfire', 'spring']) expect(HIDDEN_LIGHTS.find((l) => l.id === id)?.challenge).toBe('walk')
  })

  it('say how many are home as each one goes, and put up the closing card with the last', () => {
    release('cabin')
    vi.advanceTimersByTime(10)
    expect(huntNews().line).toMatch(/^1 of 12 home/)
    expect(huntNews().ending).toBe(false)
    HIDDEN_LIGHTS.forEach((l) => release(l.id))
    vi.advanceTimersByTime(10)
    expect(huntNews().ending).toBe(true)
    expect(huntNews().line).toBeNull()
  })

  it('can all be scattered again, the score with them but for the best time', () => {
    addHuntTime(30)
    noteThrow()
    HIDDEN_LIGHTS.forEach((l) => release(l.id))
    startOver()
    expect(sceneStore.getState().lights).toEqual([])
    expect(sceneStore.getState().storm).toBe(false)
    expect(huntNews().ending).toBe(false)
    expect(huntRecord()).toMatchObject({ seconds: 0, throws: 0, best: 30, hunt: 2 })
  })

  it('hide somewhere new after starting over, the first hunt always where it always was', () => {
    expect(currentLights()).toEqual(HIDDEN_LIGHTS)
    startOver()
    const later = currentLights()
    expect(later).toEqual(layoutOf(huntRecord().seed))
    expect(later.map((l) => l.id)).toEqual(HIDDEN_LIGHTS.map((l) => l.id))
    later.forEach((l, i) => expect([l.x, l.z], l.id).not.toEqual([HIDDEN_LIGHTS[i].x, HIDDEN_LIGHTS[i].z]))
    // The fox and the needle go by where they are now
    const ice = later.find((l) => l.challenge === 'ice')!
    expect(nearestLight(ice.x + 0.5, ice.z, [])?.id).toBe('lake')
    // A reload keeps them where they are
    forgetHuntRecord()
    expect(currentLights()).toEqual(later)
  })

  it('say where at the geyser its light hides while the burst is far off', () => {
    startOver()
    const farm = currentLights().find((l) => l.id === 'farm')!
    huntSigns.geyserIn = 90
    expect(liveHint(farm)).toBe(farm.hint)
    huntSigns.geyserIn = 10
    expect(liveHint(farm)).toMatch(/rising/)
  })

  it('say where under the ice the frozen light is, until the first crack', () => {
    startOver()
    const lake = currentLights().find((l) => l.id === 'lake')!
    huntSigns.cracks = 0
    expect(liveHint(lake)).toBe(lake.hint)
    huntSigns.cracks = 1
    expect(liveHint(lake)).toBe('the ice cracks. again.')
    huntSigns.cracks = 0
  })
})

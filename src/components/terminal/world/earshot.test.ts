import { describe, expect, it } from 'vitest'
import { RECORDING_KEYS, type RecordingKey } from '../../../utils/recordings'
import { AT_ONCE, HEARD_FROM, listenAhead, withinEarshot } from './earshot'
import { BOX } from './places/whaleSchedule'
import { SKERRY } from './places/sealsLayout'
import { PLACES, WORLD_RADIUS } from './terrain'

const wantedAt = (x: number, z: number) => {
  const wanted: RecordingKey[] = []
  listenAhead(x, z, (key) => wanted.push(key))
  return wanted
}
/** Just outside the cabin door */
const DOOR = [-1.35, 6] as const

describe('earshot', () => {
  it('gives every recording a time to be fetched: at once, or near where it is heard', () => {
    for (const key of RECORDING_KEYS) expect(key in HEARD_FROM !== (AT_ONCE as readonly string[]).includes(key), key).toBe(true)
    for (const spots of Object.values(HEARD_FROM)) expect(spots.length).toBeGreaterThan(0)
  })

  it('never asks for what was fetched on arrival', () => {
    const everywhere = [DOOR, [PLACES.farm.x, PLACES.farm.z], [PLACES.cave.x, PLACES.cave.z], [SKERRY.x, SKERRY.z]].flatMap(([x, z]) => wantedAt(x, z))
    for (const key of AT_ONCE) {
      expect(everywhere).not.toContain(key)
      expect(withinEarshot(key, 500, 500)).toBe(true)
    }
  })

  it('at the cabin door wants the fire, the farm, the horses and the fjord, and not the cave, the pool or the owl', () => {
    const wanted = wantedAt(...DOOR)
    for (const key of ['fire', 'neigh', 'snort', 'chew', 'baa', 'dogBark', 'ravenCroak', 'gullCry', 'whaleSong', 'foxBark'] as const) expect(wanted, key).toContain(key)
    for (const key of ['iceCrack', 'drip', 'simmer', 'owlHoot'] as const) expect(wanted, key).not.toContain(key)
  })

  it('wants each in good time before it can be heard', () => {
    // The fire is heard from 14 m: asked for well before that
    expect(withinEarshot('fire', PLACES.campfire.x + 35, PLACES.campfire.z)).toBe(true)
    expect(wantedAt(PLACES.cave.x - 30, PLACES.cave.z)).toEqual(expect.arrayContaining(['iceCrack', 'drip']))
    expect(wantedAt(PLACES.spring.x, PLACES.spring.z + 25)).toEqual(expect.arrayContaining(['simmer', 'drip']))
    expect(withinEarshot('owlHoot', PLACES.forest.x - 20, PLACES.forest.z - 20)).toBe(true)
    expect(withinEarshot('sealRoar', PLACES.pier.x, PLACES.pier.z + 15)).toBe(true)
  })

  it('wants everything somewhere inside the world, the fox everywhere', () => {
    for (const [key, spots] of Object.entries(HEARD_FROM)) expect(spots.some((s) => Math.hypot(s.x, s.z) < WORLD_RADIUS), key).toBe(true)
    expect(withinEarshot('foxBark', -WORLD_RADIUS, WORLD_RADIUS)).toBe(true)
  })

  it('keeps its spots where the places say the animals are', () => {
    expect(HEARD_FROM.sealRoar[0]).toMatchObject({ x: SKERRY.x, z: SKERRY.z })
    const whale = HEARD_FROM.whaleSong[0]
    expect(whale.x).toBeGreaterThan(BOX.x0)
    expect(whale.x).toBeLessThan(BOX.x1)
    expect(whale.z).toBeGreaterThan(BOX.z0)
    expect(whale.z).toBeLessThan(BOX.z1)
  })
})

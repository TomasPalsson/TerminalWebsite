import { beforeEach, describe, expect, it } from 'vitest'
import { addHuntTime, finishHunt, flushHunt, forgetHuntRecord, huntRecord, newSeed, noteThrow, previousBest, resetHuntRecord, SEEDS } from './huntRecord'

const stored = () => JSON.parse(localStorage.getItem('terminal3d-hunt') ?? 'null')

describe('the hunt record', () => {
  beforeEach(() => {
    localStorage.clear()
    forgetHuntRecord()
  })

  it('counts time and throws, and keeps them for the next visit', () => {
    addHuntTime(3)
    noteThrow()
    noteThrow()
    addHuntTime(4)
    expect(huntRecord()).toEqual({ seconds: 7, throws: 2, best: null, hunt: 1, seed: null })
    flushHunt()
    forgetHuntRecord()
    expect(huntRecord()).toEqual({ seconds: 7, throws: 2, best: null, hunt: 1, seed: null })
  })

  it('writes time down only now and then, and all of it when asked', () => {
    addHuntTime(1)
    expect(stored()).toBeNull()
    addHuntTime(1)
    flushHunt()
    expect(stored()).toEqual({ seconds: 2, throws: 0, best: null, hunt: 1, seed: null })
  })

  it('starts again from nothing, as the next hunt with a seed of its own', () => {
    addHuntTime(60)
    noteThrow()
    resetHuntRecord()
    const { seed } = huntRecord()
    expect(seed).toBeGreaterThanOrEqual(1)
    expect(seed).toBeLessThanOrEqual(SEEDS)
    expect(huntRecord()).toEqual({ seconds: 0, throws: 0, best: null, hunt: 2, seed })
    expect(stored()).toEqual({ seconds: 0, throws: 0, best: null, hunt: 2, seed })
  })

  it('keeps the seed through a reload, and never deals the same one twice running', () => {
    resetHuntRecord()
    const { seed } = huntRecord()
    forgetHuntRecord()
    expect(huntRecord()).toMatchObject({ hunt: 2, seed })
    resetHuntRecord()
    expect(huntRecord().hunt).toBe(3)
    expect(huntRecord().seed).not.toBe(seed)
    expect(newSeed(7, () => 6 / SEEDS)).toBe(8)
    expect(newSeed(SEEDS, () => 0.99999999)).toBe(1)
  })

  it('reads a record from before hunts were counted as the first hunt', () => {
    localStorage.setItem('terminal3d-hunt', '{"seconds":12,"throws":1,"best":300}')
    expect(huntRecord()).toEqual({ seconds: 12, throws: 1, best: 300, hunt: 1, seed: null })
  })

  it('deals a later hunt whose seed was lost a new one, and keeps it', () => {
    localStorage.setItem('terminal3d-hunt', '{"seconds":12,"throws":1,"best":null,"hunt":3,"seed":"x"}')
    const { seed } = huntRecord()
    expect(seed).toBeGreaterThanOrEqual(1)
    expect(stored().seed).toBe(seed)
  })

  it('keeps the best time of every hunt finished, through starting over and the next visit', () => {
    addHuntTime(900)
    finishHunt()
    expect(previousBest()).toBeNull()
    expect(huntRecord().best).toBe(900)
    resetHuntRecord()
    expect(huntRecord()).toMatchObject({ seconds: 0, throws: 0, best: 900, hunt: 2 })
    addHuntTime(1200)
    finishHunt()
    expect([previousBest(), huntRecord().best]).toEqual([900, 900])
    resetHuntRecord()
    addHuntTime(600)
    finishHunt()
    expect([previousBest(), huntRecord().best]).toEqual([900, 600])
    forgetHuntRecord()
    expect(huntRecord().best).toBe(600)
  })

  it('shrugs off a spoilt entry', () => {
    localStorage.setItem('terminal3d-hunt', '{"seconds":"a lot","throws":-3,"best":0}')
    expect(huntRecord()).toEqual({ seconds: 0, throws: 0, best: null, hunt: 1, seed: null })
    localStorage.setItem('terminal3d-hunt', 'not json')
    forgetHuntRecord()
    expect(huntRecord()).toEqual({ seconds: 0, throws: 0, best: null, hunt: 1, seed: null })
  })
})

import { beforeEach, describe, expect, it } from 'vitest'
import { addHuntTime, finishHunt, flushHunt, forgetHuntRecord, huntRecord, noteThrow, previousBest, resetHuntRecord } from './huntRecord'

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
    expect(huntRecord()).toEqual({ seconds: 7, throws: 2, best: null })
    flushHunt()
    forgetHuntRecord()
    expect(huntRecord()).toEqual({ seconds: 7, throws: 2, best: null })
  })

  it('writes time down only now and then, and all of it when asked', () => {
    addHuntTime(1)
    expect(stored()).toBeNull()
    addHuntTime(1)
    flushHunt()
    expect(stored()).toEqual({ seconds: 2, throws: 0, best: null })
  })

  it('starts again from nothing', () => {
    addHuntTime(60)
    noteThrow()
    resetHuntRecord()
    expect(huntRecord()).toEqual({ seconds: 0, throws: 0, best: null })
    expect(stored()).toEqual({ seconds: 0, throws: 0, best: null })
  })

  it('keeps the best time of every hunt finished, through starting over and the next visit', () => {
    addHuntTime(900)
    finishHunt()
    expect(previousBest()).toBeNull()
    expect(huntRecord().best).toBe(900)
    resetHuntRecord()
    expect(huntRecord()).toEqual({ seconds: 0, throws: 0, best: 900 })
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
    expect(huntRecord()).toEqual({ seconds: 0, throws: 0, best: null })
    localStorage.setItem('terminal3d-hunt', 'not json')
    forgetHuntRecord()
    expect(huntRecord()).toEqual({ seconds: 0, throws: 0, best: null })
  })
})

import { beforeEach, describe, expect, it } from 'vitest'
import { addHuntTime, flushHunt, forgetHuntRecord, huntRecord, noteThrow, resetHuntRecord } from './huntRecord'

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
    expect(huntRecord()).toEqual({ seconds: 7, throws: 2 })
    flushHunt()
    forgetHuntRecord()
    expect(huntRecord()).toEqual({ seconds: 7, throws: 2 })
  })

  it('writes time down only now and then, and all of it when asked', () => {
    addHuntTime(1)
    expect(stored()).toBeNull()
    addHuntTime(1)
    flushHunt()
    expect(stored()).toEqual({ seconds: 2, throws: 0 })
  })

  it('starts again from nothing', () => {
    addHuntTime(60)
    noteThrow()
    resetHuntRecord()
    expect(huntRecord()).toEqual({ seconds: 0, throws: 0 })
    expect(stored()).toEqual({ seconds: 0, throws: 0 })
  })

  it('shrugs off a spoilt entry', () => {
    localStorage.setItem('terminal3d-hunt', '{"seconds":"a lot","throws":-3}')
    expect(huntRecord()).toEqual({ seconds: 0, throws: 0 })
    localStorage.setItem('terminal3d-hunt', 'not json')
    forgetHuntRecord()
    expect(huntRecord()).toEqual({ seconds: 0, throws: 0 })
  })
})

import { describe, expect, it } from 'vitest'
import { nextThreat } from './hudCore'

describe('nextThreat', () => {
  it('counts to each surge, then the boss, then nothing', () => {
    expect(nextThreat(0)).toEqual({ label: 'SURGE', left: 60 })
    expect(nextThreat(60)).toEqual({ label: 'SURGE', left: 90 })
    expect(nextThreat(241)).toEqual({ label: 'BOSS', left: 59 })
    expect(nextThreat(300)).toBeNull()
  })
})

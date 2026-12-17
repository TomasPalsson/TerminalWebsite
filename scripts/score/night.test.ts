import { describe, expect, it } from 'vitest'
import { check } from './nightCheck.mjs'
import { BARS, HARMONY, MELODY } from './night.mjs'

describe('Úti: melody against harmony', () => {
  it('has every strong beat on a chord tone or a prepared suspension', () => {
    expect(check()).toEqual([])
  })

  it('catches an unprepared dissonance on the strong beat', () => {
    // B over Am7 on bar 8 beat 1, arriving from nothing
    const bad = { line: [{ at: 8 * 4, beats: 2, note: 71 }, { at: 8 * 4 + 2, beats: 2, note: 69 }] }
    expect(check(bad).length).toBeGreaterThan(0)
  })

  it('covers the whole piece with chords, ending on the suspension that the first chord resolves', () => {
    const last = HARMONY[HARMONY.length - 1]
    expect(last.at + last.beats).toBe(BARS * 4)
    expect(HARMONY[0].name).toBe('Dm9')
    expect(HARMONY.at(-2).name).toBe('Asus4')
    expect(Object.values(MELODY).flat().length).toBeGreaterThan(100)
  })
})

import { afterEach, describe, expect, it, vi } from 'vitest'
import { huntNews, hush, say, sayNote } from './huntNews'

describe('what the hunt says', () => {
  afterEach(() => {
    hush()
    vi.useRealTimers()
  })

  it('says a ticked note beside the line, never in its place', () => {
    vi.useFakeTimers()
    say(['3 of 12 home.'], 7)
    vi.advanceTimersByTime(10)
    sayNote('noted: toll the church bell.')
    expect(huntNews().line).toBe('3 of 12 home.')
    expect(huntNews().note).toBe('noted: toll the church bell.')
  })

  it('says notes one after another, each for its own time, and none is lost', () => {
    vi.useFakeTimers()
    sayNote('first', 5)
    sayNote('second', 5)
    expect(huntNews().note).toBe('first')
    vi.advanceTimersByTime(5000)
    expect(huntNews().note).toBe('second')
    vi.advanceTimersByTime(5000)
    expect(huntNews().note).toBeNull()
  })

  it('forgets waiting notes on going indoors', () => {
    vi.useFakeTimers()
    sayNote('first')
    sayNote('second')
    hush()
    vi.advanceTimersByTime(20000)
    expect(huntNews().note).toBeNull()
  })
})

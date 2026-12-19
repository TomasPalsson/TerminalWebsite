import { afterEach, describe, expect, it, vi } from 'vitest'
import { holdNotes, huntNews, hush, noteSeconds, say, sayNote } from './huntNews'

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
    expect(huntNews().note).toBeNull()
    vi.advanceTimersByTime(400)
    expect(huntNews().note).toBe('second')
    vi.advanceTimersByTime(5000)
    expect(huntNews().note).toBeNull()
    vi.advanceTimersByTime(5000)
    expect(huntNews().note).toBeNull()
  })

  it('keeps a real note up long enough to read, and longer for a long one', () => {
    vi.useFakeTimers()
    const line = 'noted: toll the church bell. 3 of 7 done; the map lists the rest.'
    expect(noteSeconds(line)).toBeGreaterThanOrEqual(5)
    expect(noteSeconds('x'.repeat(108))).toBe(9)
    expect(noteSeconds('x'.repeat(400))).toBe(10)
    sayNote(line)
    vi.advanceTimersByTime(4900)
    expect(huntNews().note).toBe(line)
    vi.advanceTimersByTime(noteSeconds(line) * 1000 - 4900)
    expect(huntNews().note).toBeNull()
  })

  it('stops the time of a note while the map or the closing card hides it', () => {
    vi.useFakeTimers()
    sayNote('first', 5)
    vi.advanceTimersByTime(2000)
    holdNotes(true)
    vi.advanceTimersByTime(30000)
    expect(huntNews().note).toBe('first')
    holdNotes(false)
    vi.advanceTimersByTime(2900)
    expect(huntNews().note).toBe('first')
    vi.advanceTimersByTime(200)
    expect(huntNews().note).toBeNull()
  })

  it('says a note that comes while another waits in hiding once that one is done', () => {
    vi.useFakeTimers()
    holdNotes(true)
    sayNote('first', 5)
    sayNote('second', 5)
    vi.advanceTimersByTime(20000)
    expect(huntNews().note).toBe('first')
    holdNotes(false)
    vi.advanceTimersByTime(5400)
    expect(huntNews().note).toBe('second')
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

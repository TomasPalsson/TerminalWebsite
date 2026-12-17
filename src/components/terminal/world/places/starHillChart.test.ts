import { describe, expect, it } from 'vitest'
import { BODIES } from './starHillFacts'
import { LINE_CHARS, wrapLines } from './starHillChart'

describe('wrapLines', () => {
  it('breaks on spaces and never exceeds the width', () => {
    const lines = wrapLines('one two three four five six seven eight nine ten', 14)
    expect(lines.every((l) => l.length <= 14)).toBe(true)
    expect(lines.join(' ')).toBe('one two three four five six seven eight nine ten')
  })

  it('keeps a word longer than the line whole', () => {
    expect(wrapLines('a extraordinarily b', 6)).toEqual(['a', 'extraordinarily', 'b'])
  })

  it('fits every fact on the card in three lines', () => {
    BODIES.forEach((b) => expect(wrapLines(b.fact, LINE_CHARS).length).toBeLessThanOrEqual(3))
  })
})

import { describe, expect, it, vi } from 'vitest'
import { keysBetween, pressKey } from './touchTyping'

describe('keysBetween', () => {
  it('types what was added', () => {
    expect(keysBetween('he', 'help')).toEqual(['l', 'p'])
  })

  it('deletes what was removed', () => {
    expect(keysBetween('help', 'he')).toEqual(['Backspace', 'Backspace'])
  })

  it('handles autocorrect replacing a word', () => {
    expect(keysBetween('scebe', 'scene ')).toEqual(['Backspace', 'Backspace', 'n', 'e', ' '])
  })
})

describe('pressKey', () => {
  it('reaches window listeners like a real keyboard', () => {
    const onKey = vi.fn()
    window.addEventListener('keydown', onKey)
    pressKey('a')
    window.removeEventListener('keydown', onKey)
    expect(onKey.mock.calls[0][0].key).toBe('a')
  })
})

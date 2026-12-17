import { describe, expect, it } from 'vitest'
import { FIELD, KEYS, keyIndexFor, keyAt, keyValue } from './keyboardLayout'

describe('keyboard layout', () => {
  it('has a full set of distinct keys', () => {
    expect(new Set(KEYS.map((k) => k.code)).size).toBe(KEYS.length)
    expect(KEYS.length).toBeGreaterThanOrEqual(101)
  })

  it('keeps every key inside the field and off its neighbours', () => {
    KEYS.forEach((a, i) => {
      expect(a.x + a.w).toBeLessThanOrEqual(FIELD.w + 1e-9)
      expect(a.y + a.h).toBeLessThanOrEqual(FIELD.h + 1e-9)
      KEYS.slice(i + 1).forEach((b) => {
        const overlap = a.x < b.x + b.w - 1e-9 && b.x < a.x + a.w - 1e-9 && a.y < b.y + b.h - 1e-9 && b.y < a.y + a.h - 1e-9
        expect(overlap, `${a.code} / ${b.code}`).toBe(false)
      })
    })
  })

  it('finds the cap for real keys and for touch typing without a code', () => {
    expect(KEYS[keyIndexFor({ code: 'KeyH', key: 'h' })!].label).toBe('H')
    expect(KEYS[keyIndexFor({ code: '', key: 'h' })!].code).toBe('KeyH')
    expect(KEYS[keyIndexFor({ code: '', key: ' ' })!].code).toBe('Space')
    expect(KEYS[keyIndexFor({ code: '', key: 'Enter' })!].code).toBe('Enter')
    expect(keyIndexFor({ code: '', key: 'þ' })).toBeUndefined()
  })

  it('knows what each cap types', () => {
    const value = (code: string) => keyValue(KEYS.find((k) => k.code === code)!)
    expect(['KeyH', 'Space', 'Enter', 'NumpadEnter', 'Backspace', 'ArrowLeft', 'ShiftLeft', 'PageUp', 'Numpad7'].map(value)).toEqual(['h', ' ', 'Enter', 'Enter', 'Backspace', 'ArrowLeft', 'Shift', 'PageUp', '7'])
  })

  it('finds the cap under a point, and nothing between the blocks', () => {
    KEYS.forEach((k) => expect(keyAt(k.x + k.w / 2, k.y + k.h / 2)).toBe(k))
    expect(keyAt(15.2, 3)).toBeUndefined()
  })
})

import { describe, expect, it } from 'vitest'
import { editLine } from './lineEditing'

const press = (key: string, mods: Partial<KeyboardEvent> = {}) => ({ key, ctrlKey: false, metaKey: false, altKey: false, ...mods })
const ctrl = (key: string) => press(key, { ctrlKey: true })

describe('editLine', () => {
  it('inserts at the cursor', () => {
    expect(editLine('hlp', 1, press('e'))).toEqual({ text: 'help', cursor: 2 })
  })

  it('runs the whole line wherever the cursor is', () => {
    expect(editLine('help', 2, press('Enter'))).toEqual({ text: 'help\n', cursor: 5 })
  })

  it('knows the shell shortcuts', () => {
    expect(editLine('scene walk on', 13, ctrl('w'))).toEqual({ text: 'scene walk ', cursor: 11 })
    expect(editLine('scene walk', 6, ctrl('u'))).toEqual({ text: 'walk', cursor: 0 })
    expect(editLine('scene walk', 5, ctrl('k'))).toEqual({ text: 'scene', cursor: 5 })
    expect(editLine('abc', 3, ctrl('a'))).toEqual({ text: 'abc', cursor: 0 })
    expect(editLine('abc', 0, ctrl('e'))).toEqual({ text: 'abc', cursor: 3 })
  })

  it('moves and deletes by word', () => {
    expect(editLine('scene walk', 10, ctrl('ArrowLeft'))?.cursor).toBe(6)
    expect(editLine('scene walk', 0, ctrl('ArrowRight'))?.cursor).toBe(5)
    expect(editLine('scene walk', 10, ctrl('Backspace'))?.text).toBe('scene ')
  })

  it('leaves browser shortcuts alone instead of typing their letter', () => {
    expect(editLine('', 0, ctrl('t'))).toBeNull()
    expect(editLine('', 0, press('l', { metaKey: true }))).toBeNull()
  })

  it('types what AltGr gives on a Nordic keyboard', () => {
    expect(editLine('', 0, press('@', { ctrlKey: true, altKey: true }))?.text).toBe('@')
  })
})

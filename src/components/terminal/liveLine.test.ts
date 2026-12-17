import { describe, expect, it } from 'vitest'
import { describeLine, suggestRest } from './liveLine'

const commands = ['help', 'scene', 'clear', 'cat', 'calc']
const typed = (text: string, over = {}) => describeLine({ text, cursor: text.length, history: [], commands, hints: null, searching: false, ...over })

describe('suggestRest', () => {
  it('prefers the newest matching command over names', () => {
    expect(suggestRest('sc', ['scene walk', 'scene film', 'help'], commands)).toBe('ene film')
  })

  it('falls back to the shortest command name, and to nothing', () => {
    expect(suggestRest('ca', [], commands)).toBe('t')
    expect(suggestRest('', ['help'], commands)).toBe('')
    expect(suggestRest('zzz', ['help'], commands)).toBe('')
  })
})

describe('describeLine', () => {
  it('flags a first word that is no command, but not one still being typed', () => {
    expect(typed('sce').valid).toBe(true)
    expect(typed('scx').valid).toBe(false)
    expect(typed('sce walk').valid).toBe(false)
    expect(typed('scene walk').valid).toBe(true)
  })

  it('suggests only at the end of the line', () => {
    expect(typed('he').ghost).toBe('lp')
    expect(typed('he', { cursor: 1 }).ghost).toBe('')
  })

  it('shows what a history search has found', () => {
    expect(typed('WALK', { searching: true, history: ['scene walk', 'help'] }).search).toBe('scene walk')
    expect(typed('nope', { searching: true, history: ['help'] }).search).toBe('')
  })
})

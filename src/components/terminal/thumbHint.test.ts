import { describe, expect, it } from 'vitest'
import { LEARN_AFTER, LOOKED, STILL_AGAIN, WALKED, thumbHintShown, thumbSecond, type Thumbs } from './thumbHint'

const fresh = (): Thumbs => ({ walked: 0, looked: 0, seconds: 0, idle: 0 })
const play = (t: Thumbs, seconds: number, holding = false) => {
  for (let i = 0; i < seconds; i++) thumbSecond(holding, t)
}

describe('the hint that says how the thumbs walk and look', () => {
  it('is up at the start', () => {
    expect(thumbHintShown(fresh())).toBe(true)
  })

  it('goes once the walker has both walked and looked', () => {
    const t = { ...fresh(), walked: WALKED, looked: LOOKED - 1 }
    play(t, 3)
    expect(thumbHintShown(t)).toBe(true)
    t.looked = LOOKED
    expect(thumbHintShown(t)).toBe(false)
  })

  it('never comes back to somebody who walked and looked, however long they stand', () => {
    const t = { ...fresh(), walked: WALKED, looked: LOOKED }
    play(t, 300)
    expect(thumbHintShown(t)).toBe(false)
  })

  it('goes after a while of play even untouched, and comes back to somebody standing still a long time', () => {
    const t = fresh()
    play(t, LEARN_AFTER - 1)
    expect(thumbHintShown(t)).toBe(true)
    play(t, 1)
    expect(thumbHintShown(t)).toBe(false)
    play(t, STILL_AGAIN - LEARN_AFTER - 1)
    expect(thumbHintShown(t)).toBe(false)
    play(t, 1)
    expect(thumbHintShown(t)).toBe(true)
  })

  it('counts a held stick as walking, not standing still', () => {
    const t = { ...fresh(), walked: WALKED }
    play(t, STILL_AGAIN + 10, true)
    expect(t.idle).toBe(0)
    expect(thumbHintShown(t)).toBe(false)
  })
})

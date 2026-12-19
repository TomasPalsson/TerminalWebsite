import { describe, expect, it } from 'vitest'
import { jump, jumpWish, onRestartKey, pressRestart } from './wishes'

describe('wishes', () => {
  it('keeps a jump asked for by the button until the feet take it', () => {
    jumpWish.asked = false
    jump()
    expect(jumpWish.asked).toBe(true)
  })

  it('tells whoever listens for R, and nobody once they stop', () => {
    let heard = 0
    const stop = onRestartKey(() => heard++)
    pressRestart()
    stop()
    pressRestart()
    expect(heard).toBe(1)
  })
})

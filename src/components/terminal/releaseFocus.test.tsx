import { describe, it, expect, vi } from 'vitest'
import { fireEvent, render, screen } from '@testing-library/react'
import React from 'react'
import { releaseFocus } from './releaseFocus'

const setup = () => {
  const onPress = vi.fn()
  render(
    <div onClick={releaseFocus}>
      <button onClick={onPress}>side</button>
    </div>
  )
  const button = screen.getByRole('button', { name: 'side' })
  button.focus()
  return { button, onPress }
}

describe('releaseFocus', () => {
  it('drops focus after a mouse click so Enter goes to the terminal, not the button', () => {
    const { button, onPress } = setup()
    fireEvent.click(button, { detail: 1 })
    expect(onPress).toHaveBeenCalledTimes(1)
    expect(document.activeElement).not.toBe(button)
  })

  it('keeps focus when the button was pressed from the keyboard', () => {
    const { button } = setup()
    fireEvent.click(button, { detail: 0 })
    expect(document.activeElement).toBe(button)
  })
})

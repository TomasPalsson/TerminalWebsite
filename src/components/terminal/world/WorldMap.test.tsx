import { beforeAll, describe, it, expect, vi } from 'vitest'
import { fireEvent, render, screen } from '@testing-library/react'
import React from 'react'
import { WorldMap } from './WorldMap'

const UPRIGHT = '[@media(max-width:639px)_and_(min-height:501px)]:hidden'
const SIDEWAYS = '[@media(max-height:500px)]:hidden'
/** Whether an element is put away on a small screen (a phone either way up) */
const offOnSmall = (e: Element) => e.className.includes(UPRIGHT) && e.className.includes(SIDEWAYS)
const credits = () => screen.getByText(/recordings by other people/).className

describe('WorldMap on a small screen', () => {
  // jsdom draws nothing: the paper is left blank
  beforeAll(() => void vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(null))

  it('shows the paper first, the notes put away behind their tab', () => {
    const { container } = render(<WorldMap here={null} />)
    expect(screen.getByRole('tab', { name: 'map' }).getAttribute('aria-selected')).toBe('true')
    expect(offOnSmall(container.querySelector('canvas')!)).toBe(false)
    expect(offOnSmall(container.querySelector('ul')!.parentElement!)).toBe(true)
  })

  it('swaps to the notes, with their count on the tab, and back', () => {
    const { container } = render(<WorldMap here={null} />)
    const notes = screen.getByRole('tab', { name: /^notes \d+\/\d+$/ })
    fireEvent.click(notes)
    expect(notes.getAttribute('aria-selected')).toBe('true')
    expect(offOnSmall(container.querySelector('canvas')!)).toBe(true)
    expect(offOnSmall(container.querySelector('ul')!.parentElement!)).toBe(false)
    fireEvent.click(screen.getByRole('tab', { name: 'map' }))
    expect(offOnSmall(container.querySelector('canvas')!)).toBe(false)
  })

  it('puts the credits beside the paper on a phone on its side, and with the notes on an upright one', () => {
    render(<WorldMap here={null} />)
    expect(credits()).toContain(UPRIGHT)
    expect(credits()).not.toContain(SIDEWAYS)
    fireEvent.click(screen.getByRole('tab', { name: /^notes/ }))
    expect(credits()).toContain(SIDEWAYS)
    expect(credits()).not.toContain(UPRIGHT)
  })

  it('keeps the tabs to small screens: a big one has the paper and the notes together', () => {
    render(<WorldMap here={null} />)
    expect(screen.getByRole('tablist').className).toMatch(/^hidden max-sm:flex/)
  })
})

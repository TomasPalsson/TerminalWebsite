import { describe, expect, it } from 'vitest'
import { QUALITY, guessQuality, pixelRatioFor, slowerTier, stepDown } from './quality'

describe('guessQuality', () => {
  it.each([
    ['ANGLE (NVIDIA, NVIDIA GeForce RTX 4070 Ti Direct3D11)', false, 'high'],
    ['ANGLE (Apple, ANGLE Metal Renderer: Apple M2)', false, 'high'],
    ['ANGLE (Intel, Intel(R) UHD Graphics 620 Direct3D11)', false, 'medium'],
    ['Adreno (TM) 740', true, 'low'],
    ['Apple GPU', true, 'low'],
    ['ANGLE (Google, Vulkan 1.3.0 (SwiftShader Device (Subzero)))', false, 'minimal'],
    ['', false, 'high'],
  ])('%s (touch: %s) starts at %s', (renderer, touch, expected) => {
    expect(guessQuality({ renderer, touch })).toBe(expected)
  })
})

describe('stepDown', () => {
  it('walks down to minimal and stays there', () => {
    expect(stepDown('high')).toBe('medium')
    expect(stepDown('medium')).toBe('low')
    expect(stepDown('low')).toBe('minimal')
    expect(stepDown('minimal')).toBe('minimal')
  })
})

describe('slowerTier', () => {
  it('takes one step when just short, two when hopeless', () => {
    expect(slowerTier('high', 40)).toBe('medium')
    expect(slowerTier('high', 12)).toBe('low')
  })
})

describe('pixelRatioFor', () => {
  it('keeps every screen inside the budget', () => {
    const screens = [{ width: 390, height: 700 }, { width: 1600, height: 900 }, { width: 3840, height: 2000 }]
    screens.forEach((size) => {
      const ratio = pixelRatioFor('high', size, 3)
      expect(size.width * size.height * ratio ** 2).toBeLessThanOrEqual(QUALITY.high.pixels + 1)
    })
  })

  it('never renders above the native ratio', () => {
    expect(pixelRatioFor('high', { width: 800, height: 600 }, 1)).toBe(1)
  })
})

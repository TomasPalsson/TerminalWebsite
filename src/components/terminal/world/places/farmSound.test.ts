import { beforeEach, describe, expect, it, vi } from 'vitest'
import { sceneStore } from '../../sceneStore'

const starts: number[] = []
const created = { oscillators: 0 }

function param(record?: number[]) {
  return { value: 0, setValueAtTime: (v: number) => record?.push(v), linearRampToValueAtTime: vi.fn(), exponentialRampToValueAtTime: vi.fn() }
}
const node = () => ({ connect: vi.fn(), start: vi.fn(), stop: vi.fn(), type: '', frequency: param(), gain: param(), Q: param() })

const context = {
  currentTime: 1,
  destination: {},
  createOscillator: () => {
    created.oscillators += 1
    const o = node()
    o.frequency = param(starts)
    return o
  },
  createGain: () => node(),
  createBiquadFilter: () => node(),
}

vi.mock('../../../../utils/audio', () => ({ liveContext: () => context }))

import { baa, baaRate } from './farmSound'

describe('baa', () => {
  beforeEach(() => {
    starts.length = 0
    created.oscillators = 0
    sceneStore.setState({ sound: true })
  })

  it('gives every sheep its own pitch', () => {
    baa(0.7)
    baa(1.6)
    const [deep, high] = [starts[0], starts[1]]
    expect(high).toBeGreaterThan(deep * 2)
  })

  it('is silent when sound is off', () => {
    sceneStore.setState({ sound: false })
    baa(1)
    expect(created.oscillators).toBe(0)
  })

  it('moves a recorded bleat far less than the made voice, so a lamb stays a sheep', () => {
    expect(baaRate(1)).toBe(1)
    expect(baaRate(1.6)).toBeGreaterThan(1.1)
    expect(baaRate(1.6)).toBeLessThan(1.3)
    expect(baaRate(0.7)).toBeGreaterThan(0.8)
  })
})

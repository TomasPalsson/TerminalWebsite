import { describe, expect, it, vi } from 'vitest'

/** Just enough of an AudioContext to count what a call builds */
function fakeContext() {
  const made: string[] = []
  const param = () => ({ value: 0, setValueAtTime: vi.fn(), exponentialRampToValueAtTime: vi.fn() })
  const node = (kind: string, extra: object = {}) => {
    made.push(kind)
    return { connect: vi.fn((to: unknown) => to), start: vi.fn(), stop: vi.fn(), ...extra }
  }
  const ctx = {
    currentTime: 0,
    destination: {},
    createBiquadFilter: () => node('filter', { frequency: param(), Q: param(), type: '' }),
    createGain: () => node('gain', { gain: param() }),
    createOscillator: () => node('osc', { frequency: param(), type: '' }),
  }
  return { ctx, made }
}

async function load(sound: boolean) {
  vi.resetModules()
  const { ctx, made } = fakeContext()
  vi.doMock('../../../../utils/audio', () => ({ liveContext: () => ctx }))
  vi.doMock('../../sceneStore', () => ({ sceneStore: { getState: () => ({ sound }) } }))
  return { ...(await import('./birdsSound')), made }
}

describe('bird calls', () => {
  it('carry less the further off, and not at all past their reach', async () => {
    const { carried } = await load(true)
    expect(carried(0, 70)).toBe(1)
    expect(carried(30, 70)).toBeLessThan(carried(10, 70))
    expect(carried(90, 70)).toBe(0)
  })

  it('croak with as many croaks as asked for, each a hoarse pair of voices', async () => {
    const { croak, made } = await load(true)
    croak(5, 1, 3)
    // Two notes a croak, each a voice and the flutter that roughens it
    expect(made.filter((kind) => kind === 'osc').length).toBe(3 * 2 * 2)
  })

  it('cry like a gull in a run of mews', async () => {
    const { gullCry, made } = await load(true)
    gullCry(40)
    expect(made.filter((kind) => kind === 'osc').length).toBe(12)
  })

  it('make nothing when sound is off or the bird is out of earshot', async () => {
    const off = await load(false)
    off.croak(5)
    off.gullCry(5)
    expect(off.made.length).toBe(0)
    const far = await load(true)
    far.croak(500)
    far.gullCry(500)
    expect(far.made.length).toBe(0)
  })
})

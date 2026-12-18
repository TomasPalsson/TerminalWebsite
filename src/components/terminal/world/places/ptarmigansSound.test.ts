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
    sampleRate: 8000,
    destination: {},
    createBuffer: (_channels: number, length: number, sampleRate: number) => ({ sampleRate, getChannelData: () => new Float32Array(length) }),
    createBufferSource: () => node('noise', { buffer: null, loop: false }),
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
  return { ...(await import('./ptarmigansSound')), made }
}

const count = (made: string[], kind: string) => made.filter((k) => k === kind).length

describe('the sounds of a covey', () => {
  it('carry less the further off, and not at all past their reach', async () => {
    const { heard } = await load(true)
    expect(heard(0, 45)).toBe(1)
    expect(heard(30, 45)).toBeLessThan(heard(10, 45))
    expect(heard(60, 45)).toBe(0)
  })

  it('whirr with one beaten rush of air a bird, four at most', async () => {
    const few = await load(true)
    few.whirr(3, 2)
    expect(count(few.made, 'noise')).toBe(2)
    expect(count(few.made, 'osc')).toBe(2)
    const many = await load(true)
    many.whirr(3, 6)
    expect(count(many.made, 'noise')).toBe(4)
  })

  it('rattle in one long creak and three short, each a voice chopped by a beat', async () => {
    const { rattle, made } = await load(true)
    rattle(10)
    expect(count(made, 'osc')).toBe(4 * 2)
    expect(count(made, 'filter')).toBe(4)
  })

  it('make nothing when sound is off or the birds are out of earshot', async () => {
    const off = await load(false)
    off.whirr(3, 5)
    off.rattle(3)
    expect(off.made.length).toBe(0)
    const far = await load(true)
    far.whirr(300, 5)
    far.rattle(300)
    expect(far.made.length).toBe(0)
  })
})

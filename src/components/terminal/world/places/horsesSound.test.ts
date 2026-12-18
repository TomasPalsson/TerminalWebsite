import { describe, expect, it, vi } from 'vitest'

/** Just enough of an AudioContext to count what a sound builds */
function fakeContext() {
  const made: string[] = []
  const param = () => ({ value: 0, setValueAtTime: vi.fn(), exponentialRampToValueAtTime: vi.fn() })
  const node = (kind: string, extra: object = {}) => {
    made.push(kind)
    const n: Record<string, unknown> = { connect: vi.fn((to: unknown) => to), start: vi.fn(), stop: vi.fn(), ...extra }
    return n
  }
  const ctx = {
    currentTime: 0,
    sampleRate: 8000,
    destination: {},
    createBuffer: (_c: number, length: number) => ({ getChannelData: () => new Float32Array(length), sampleRate: 8000 }),
    createBufferSource: () => node('source'),
    createBiquadFilter: () => node('filter', { frequency: param(), Q: param(), type: '' }),
    createGain: () => node('gain', { gain: param() }),
    createOscillator: () => node('osc', { frequency: param(), type: '' }),
  }
  return { ctx, made }
}

describe('horse sounds', () => {
  it.each(['snort', 'neigh', 'crunch'] as const)('builds %s from nodes and never throws', async (sound) => {
    vi.resetModules()
    const { ctx, made } = fakeContext()
    vi.doMock('../../../../utils/audio', () => ({ liveContext: () => ctx }))
    const { playHorse } = await import('./horsesSound')
    expect(() => playHorse(sound, 0.7)).not.toThrow()
    expect(made.length).toBeGreaterThan(3)
  })

  it('makes a neigh from a voice and a shake, and a crunch from several bites', async () => {
    vi.resetModules()
    const neigh = fakeContext()
    vi.doMock('../../../../utils/audio', () => ({ liveContext: () => neigh.ctx }))
    const { playHorse } = await import('./horsesSound')
    playHorse('neigh')
    expect(neigh.made.filter((k) => k === 'osc')).toHaveLength(2)
    const crunch = fakeContext()
    vi.doMock('../../../../utils/audio', () => ({ liveContext: () => crunch.ctx }))
    vi.resetModules()
    const again = await import('./horsesSound')
    again.playHorse('crunch')
    expect(crunch.made.filter((k) => k === 'source').length).toBeGreaterThanOrEqual(4)
  })

  it('plays the real horse instead once its recording has arrived, quieter from further off', async () => {
    vi.resetModules()
    const { ctx, made } = fakeContext()
    const playRecording = vi.fn(() => true)
    vi.doMock('../../../../utils/audio', () => ({ liveContext: () => ctx }))
    vi.doMock('../../../../utils/recordings', () => ({ playRecording }))
    const { playHorse } = await import('./horsesSound')
    playHorse('neigh', 1)
    playHorse('neigh', 0.5)
    playHorse('crunch', 1)
    expect(made).toHaveLength(0)
    const [near, far, bite] = playRecording.mock.calls as unknown as [string, { gain: number }][]
    expect(near[0]).toBe('neigh')
    expect(far[1].gain).toBeCloseTo(near[1].gain / 2)
    expect(bite[0]).toBe('chew')
    vi.doUnmock('../../../../utils/recordings')
  })
})

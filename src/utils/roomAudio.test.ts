import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const param = () => ({ value: 0, setValueAtTime: vi.fn(), linearRampToValueAtTime: vi.fn(), exponentialRampToValueAtTime: vi.fn(), setTargetAtTime: vi.fn(), cancelScheduledValues: vi.fn() })
const node = () => ({ connect: vi.fn(), disconnect: vi.fn(), start: vi.fn(), stop: vi.fn(), gain: param(), frequency: param(), detune: param(), type: '', buffer: null as unknown, loop: false })
const made: ReturnType<typeof node>[] = []
const make = () => {
  const n = node()
  made.push(n)
  return n
}
const element = { loop: false, paused: true, currentTime: 0, play: vi.fn(() => Promise.resolve()), pause: vi.fn() }
vi.stubGlobal('Audio', vi.fn(function () { return element }))
const ctx = {
  state: 'running',
  currentTime: 0,
  sampleRate: 1000,
  destination: {},
  createGain: make,
  createBiquadFilter: make,
  createOscillator: make,
  createBufferSource: make,
  createMediaElementSource: make,
  createAnalyser: make,
  createBuffer: (_: number, length: number) => ({ getChannelData: () => new Float32Array(length) }),
}
vi.mock('./audio', () => ({ liveContext: () => ctx }))

const { setMusic, setHearth } = await import('./roomAudio')
const loops = () => made.filter((n) => n.loop)

describe('lasting room sounds', () => {
  beforeEach(() => {
    vi.useFakeTimers()
    made.length = 0
  })
  afterEach(() => {
    setMusic(false)
    setHearth(false)
    vi.runAllTimers()
    element.pause.mockClear()
    element.play.mockClear()
    vi.useRealTimers()
  })

  it('starts the hearth once however often it is asked', () => {
    setHearth(true)
    setHearth(true)
    expect(loops()).toHaveLength(2)
  })

  it('stops every loop it started', () => {
    setHearth(true)
    setHearth(false)
    expect(loops().every((n) => n.stop.mock.calls.length === 1)).toBe(true)
  })

  describe('the record', () => {
    it('does not load anything before it is asked for', () => {
      expect(Audio).not.toHaveBeenCalled()
    })

    it('drops the needle where the film needs it', () => {
      setMusic(true, 13)
      expect(element.currentTime).toBe(13)
      expect(element.play).toHaveBeenCalledTimes(1)
    })

    it('stops turning after the fade, not before', () => {
      setMusic(true)
      setMusic(false)
      expect(element.pause).not.toHaveBeenCalled()
      vi.advanceTimersByTime(2000)
      expect(element.pause).toHaveBeenCalledTimes(1)
    })

    it('keeps playing when started again during the fade', () => {
      setMusic(true)
      setMusic(false)
      setMusic(true)
      vi.advanceTimersByTime(2000)
      expect(element.pause).not.toHaveBeenCalled()
    })
  })
})

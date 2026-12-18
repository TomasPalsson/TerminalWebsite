import { existsSync, readFileSync, statSync } from 'node:fs'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { RECORDING_TABLE } from './recordingTable'

/** Just enough of an AudioContext to see what a play builds and where it starts */
function fakeContext() {
  const param = () => ({ value: 0, setValueAtTime: vi.fn(), setTargetAtTime: vi.fn(), exponentialRampToValueAtTime: vi.fn() })
  const sources: { start: ReturnType<typeof vi.fn>; stop: ReturnType<typeof vi.fn>; loop: boolean; loopStart: number; loopEnd: number; playbackRate: { value: number } }[] = []
  const gains: { gain: ReturnType<typeof param>; connect: ReturnType<typeof vi.fn> }[] = []
  const ctx = {
    currentTime: 2,
    destination: { name: 'speakers' },
    decodeAudioData: vi.fn((_data: ArrayBuffer, done: (b: object) => void) => done({ decoded: true })),
    createBufferSource: () => {
      const s = { start: vi.fn(), stop: vi.fn(), connect: vi.fn(), loop: false, loopStart: 0, loopEnd: 0, playbackRate: { value: 1 }, buffer: null }
      sources.push(s)
      return s
    },
    createGain: () => {
      const g = { gain: param(), connect: vi.fn() }
      gains.push(g)
      return g
    },
    createStereoPanner: () => ({ pan: param(), connect: vi.fn(), disconnect: vi.fn() }),
  }
  return { ctx, sources, gains }
}

let fake = fakeContext()
let live: object | null = null
vi.mock('./audio', () => ({ liveContext: () => live }))

import { RECORDING_KEYS, feedBed, hasRecording, loadRecording, loopOf, pickTake, playGrain, playRecording, rateFor, resetRecordingsForTests, pathOf, startBed, takesOf, urlOf, wantRecording } from './recordings'

const arrives = () => vi.fn(() => Promise.resolve({ ok: true, arrayBuffer: () => Promise.resolve(new ArrayBuffer(8)) }))

beforeEach(() => {
  resetRecordingsForTests()
  fake = fakeContext()
  live = fake.ctx
  vi.stubGlobal('fetch', arrives())
})
afterEach(() => {
  vi.unstubAllGlobals()
  vi.useRealTimers()
})

describe('the table of recordings', () => {
  it('gives every recording a file, and either takes or a loop that lie inside it', () => {
    expect(RECORDING_KEYS.length).toBeGreaterThan(10)
    for (const key of RECORDING_KEYS) {
      const { file, seconds } = RECORDING_TABLE[key]
      const [takes, loop] = [takesOf(key), loopOf(key)]
      expect(file).toBe(`${key}.mp3`)
      expect(takes.length > 0).not.toBe(loop !== null)
      let end = 0
      for (const [from, length] of takes) {
        // One take ends before the next begins, with silence between
        expect(from).toBeGreaterThan(end)
        end = from + length
        expect(end).toBeLessThan(seconds)
      }
      if (loop) expect(loop[0] > 0 && loop[0] + loop[1] < seconds && loop[1] > 5).toBe(true)
    }
  })

  it('has every file on disk, small, and credited', () => {
    const credits = JSON.parse(readFileSync('public/audio/world/credits.json', 'utf8')) as Record<string, string>[]
    let bytes = 0
    for (const key of RECORDING_KEYS) {
      const path = `public${pathOf(key)}`
      expect(existsSync(path), path).toBe(true)
      const size = statSync(path).size
      expect(size).toBeGreaterThan(5_000)
      expect(size).toBeLessThan(200_000)
      bytes += size
      const credit = credits.find((c) => c.file === RECORDING_TABLE[key].file)
      expect(credit, key).toBeDefined()
      expect(credit?.title && credit.author && credit.url.startsWith('https://')).toBeTruthy()
      expect(['CC0', 'Public domain', 'CC BY 4.0']).toContain(credit?.licence)
    }
    expect(credits).toHaveLength(RECORDING_KEYS.length)
    expect(bytes).toBeLessThan(1_500_000)
  })
})

describe('choosing a take', () => {
  it('never plays the same take twice in a row, and reaches every other one', () => {
    for (let last = 0; last < 5; last++) {
      const seen = new Set<number>()
      for (let r = 0; r < 1; r += 0.01) seen.add(pickTake(5, last, r))
      expect(seen.has(last)).toBe(false)
      expect(seen.size).toBe(4)
    }
  })

  it('takes any of them the first time, and the only one when there is one', () => {
    expect(new Set([0, 0.34, 0.67, 0.999].map((r) => pickTake(3, -1, r)))).toEqual(new Set([0, 1, 2]))
    expect(pickTake(1, 0, 0.9)).toBe(0)
  })

  it('strays from true pitch by no more than the spread', () => {
    expect(rateFor(0.1, 0)).toBeCloseTo(0.9)
    expect(rateFor(0.1, 1)).toBeCloseTo(1.1)
    expect(rateFor(0, 0.3)).toBe(1)
  })
})

describe('playing', () => {
  it('answers false until the recording has arrived, and asks for it only once', async () => {
    expect(playRecording('step')).toBe(false)
    expect(playRecording('step')).toBe(false)
    expect(fetch).toHaveBeenCalledTimes(1)
    expect(fetch).toHaveBeenCalledWith(urlOf('step'))
    expect(urlOf('step')).toMatch(/^\/audio\/world\/step\.mp3\?v=[0-9a-f]+$/)
    await loadRecording('step')
    expect(playRecording('step')).toBe(true)
  })

  it('answers false for good when the file cannot be had, or there is no sound at all', async () => {
    vi.stubGlobal('fetch', vi.fn(() => Promise.resolve({ ok: false })))
    expect(await loadRecording('baa')).toBeNull()
    expect(playRecording('baa')).toBe(false)
    expect(hasRecording('baa')).toBe(false)
    expect(fetch).toHaveBeenCalledTimes(1)
    vi.stubGlobal('fetch', vi.fn(() => Promise.reject(new Error('offline'))))
    expect(await loadRecording('neigh')).toBeNull()
    live = null
    expect(await loadRecording('snort')).toBeNull()
    expect(playRecording('snort')).toBe(false)
  })

  it('plays the take it was asked for, from where it lies in the file, at the gain and speed given', async () => {
    await loadRecording('baa')
    const into = { name: 'bus' }
    expect(playRecording('baa', { take: 2, gain: 0.25, rate: 1.2, spread: 0, delay: 0.5, out: into as unknown as AudioNode })).toBe(true)
    const [from, seconds] = takesOf('baa')[2]
    expect(fake.sources[0].start).toHaveBeenCalledWith(2.5, from, seconds)
    expect(fake.sources[0].playbackRate.value).toBeCloseTo(1.2)
    expect(fake.gains[0].gain.value).toBe(0.25)
    expect(fake.gains[0].connect).toHaveBeenCalledWith(into)
  })

  it('goes to the speakers when not told where, and varies the take', async () => {
    await loadRecording('step')
    const starts = new Set<number>()
    for (let i = 0; i < 12; i++) {
      playRecording('step')
      starts.add(fake.sources[i].start.mock.calls[0][1] as number)
    }
    expect(fake.gains[0].connect).toHaveBeenCalledWith(fake.ctx.destination)
    expect(starts.size).toBeGreaterThan(2)
    const order = fake.sources.map((s) => s.start.mock.calls[0][1] as number)
    expect(order.some((v, i) => i > 0 && v === order[i - 1])).toBe(false)
  })

  it('does not play a take from a loop, or a grain from takes', async () => {
    await Promise.all([loadRecording('wind'), loadRecording('step')])
    expect(playRecording('wind')).toBe(false)
    expect(playGrain('step', 1)).toBe(false)
    expect(startBed('step')).toBeNull()
  })

  it('plays a grain from inside the loop', async () => {
    await loadRecording('simmer')
    expect(playGrain('simmer', 1.5, { gain: 0.1 })).toBe(true)
    const [, from, seconds] = fake.sources[0].start.mock.calls[0] as number[]
    const [start, length] = loopOf('simmer') ?? [0, 0]
    expect(from).toBeGreaterThanOrEqual(start)
    expect(from + seconds).toBeLessThanOrEqual(start + length)
  })
})

describe('beds', () => {
  it('loops between the marks, silent until its level is moved', async () => {
    expect(startBed('sea')).toBeNull()
    await loadRecording('sea')
    const bed = startBed('sea')
    const [start, length] = loopOf('sea') ?? [0, 0]
    expect(fake.sources[0].loop).toBe(true)
    expect(fake.sources[0].loopStart).toBe(start)
    expect(fake.sources[0].loopEnd).toBe(start + length)
    expect(bed?.level.gain.value).toBe(0)
    bed?.stop()
    expect(fake.sources[0].stop).toHaveBeenCalled()
  })

  it('burns while it is fed and dies down when the feeding stops', async () => {
    expect(feedBed('fire', 0.5)).toBe(false)
    await loadRecording('fire')
    vi.useFakeTimers()
    expect(feedBed('fire', 0.5, 0.2, 3)).toBe(true)
    vi.advanceTimersByTime(2000)
    expect(feedBed('fire', 0.3, 0, 3)).toBe(true)
    // One fire, however often it is fed
    expect(fake.sources).toHaveLength(1)
    const level = fake.gains[0].gain.setTargetAtTime
    expect(level.mock.calls.map((c) => c[0])).toEqual([0.5, 0.3])
    vi.advanceTimersByTime(2900)
    expect(fake.sources[0].stop).not.toHaveBeenCalled()
    vi.advanceTimersByTime(200)
    expect(level.mock.calls.at(-1)?.[0]).toBe(0)
    vi.advanceTimersByTime(3000)
    expect(fake.sources[0].stop).toHaveBeenCalled()
    // And it can be lit again
    expect(feedBed('fire', 0.4)).toBe(true)
    expect(fake.sources).toHaveLength(2)
  })
})

describe('wanting a recording without hurry', () => {
  /** Fetches that finish when told to, in the order they were asked for */
  function slowFetch() {
    const asked: string[] = []
    const finish: (() => void)[] = []
    vi.stubGlobal('fetch', vi.fn((url: string) => {
      asked.push(url)
      return new Promise((done) => finish.push(() => done({ ok: true, arrayBuffer: () => Promise.resolve(new ArrayBuffer(8)) })))
    }))
    return { asked, finish }
  }
  const settle = async () => {
    for (let i = 0; i < 8; i++) await Promise.resolve()
  }

  it('fetches one at a time, in the order asked, each only once', async () => {
    const { asked, finish } = slowFetch()
    wantRecording('baa')
    wantRecording('fire')
    wantRecording('baa')
    await settle()
    expect(asked).toEqual([urlOf('baa')])
    finish[0]()
    await loadRecording('baa')
    await settle()
    expect(asked).toEqual([urlOf('baa'), urlOf('fire')])
    wantRecording('baa')
    wantRecording('fire')
    await settle()
    expect(asked).toHaveLength(2)
    expect(playRecording('baa')).toBe(true)
  })

  it('does nothing without sound, and may be asked again once there is', async () => {
    live = null
    wantRecording('drip')
    await settle()
    expect(fetch).not.toHaveBeenCalled()
    live = fake.ctx
    wantRecording('drip')
    await settle()
    expect(fetch).toHaveBeenCalledWith(urlOf('drip'))
  })

  it('does not hold up a recording somebody tries to play meanwhile', async () => {
    const { asked } = slowFetch()
    wantRecording('baa')
    wantRecording('drip')
    await settle()
    expect(playRecording('drip')).toBe(false)
    expect(asked).toEqual([urlOf('baa'), urlOf('drip')])
  })
})

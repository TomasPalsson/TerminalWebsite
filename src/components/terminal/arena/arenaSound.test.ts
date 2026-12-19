import { describe, expect, it } from 'vitest'
import { arenaSound, chimeFreq, layerGain, makeLimiter, stepSeconds, stepsDue } from './arenaSound'
import { bassCutoff } from './arenaMusic'
import type { ArenaEvent } from './types'

describe('chimeFreq', () => {
  it('climbs a pentatonic step per gem and holds at the top', () => {
    expect(chimeFreq(0)).toBeCloseTo(261.63)
    expect(chimeFreq(5)).toBeCloseTo(523.26)
    expect(chimeFreq(1)).toBeGreaterThan(chimeFreq(0))
    expect(chimeFreq(15)).toBeCloseTo(261.63 * 8)
    expect(chimeFreq(99)).toBe(chimeFreq(15))
  })
})

describe('makeLimiter', () => {
  it('lets through at most N per second', () => {
    const ok = makeLimiter(10)
    const times = Array.from({ length: 100 }, (_, i) => i * 0.01)
    expect(times.filter((t) => ok(t)).length).toBe(10)
  })
})

describe('scheduler math', () => {
  it('a 16th at 128 bpm is 117.19 ms', () => {
    expect(stepSeconds(128)).toBeCloseTo(0.1171875)
  })
  it('counts steps starting inside the lookahead window', () => {
    expect(stepsDue(1, 0.5, 0.12, 0.117)).toBe(0)
    expect(stepsDue(1, 0.95, 0.12, 0.117)).toBe(1)
    expect(stepsDue(1, 1, 0.12, 0.117)).toBe(2)
  })
  it('fades layers by intensity', () => {
    expect(layerGain(0.2, 0.35)).toBe(0)
    expect(layerGain(0.45, 0.35)).toBe(1)
    expect(bassCutoff(1)).toBeGreaterThan(bassCutoff(0))
  })
})

describe('arenaSound without an audio context', () => {
  const events: ArenaEvent[] = [
    { type: 'shoot', x: 0, y: 0, z: 0 },
    { type: 'hit', x: 0, y: 0, z: 0, dmg: 5, crit: true },
    { type: 'kill', x: 0, y: 0, z: 0, kind: 'bug', elite: true },
    { type: 'pickup', kind: 'xp', streak: 3 },
    { type: 'chest', got: ['rapid'] },
    { type: 'hurt', dmg: 4 },
    { type: 'levelup', level: 2 },
    { type: 'zap', points: [] },
    { type: 'ping', x: 0, z: 0, radius: 5 },
    { type: 'explode', x: 0, y: 0, z: 0, radius: 3 },
    { type: 'boss', phase: 'warn' },
    { type: 'over', won: true },
    { type: 'surge' },
    { type: 'evolve', id: 'bluescreen' },
    { type: 'bomb', x: 0, z: 0 },
    { type: 'enemyShot', x: 0, y: 1, z: 0 },
    { type: 'crate', x: 0, z: 0 },
    { type: 'revive' },
  ]
  it('play, intensity, restart and stop never throw', () => {
    const stop = arenaSound.start()
    events.forEach((e) => expect(() => arenaSound.play(e)).not.toThrow())
    arenaSound.intensity(0.9)
    arenaSound.restart()
    expect(() => stop()).not.toThrow()
  })
})

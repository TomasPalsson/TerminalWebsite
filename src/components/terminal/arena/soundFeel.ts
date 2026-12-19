import type { EnemyKind } from './types'
import { chimeFreq, makeLimiter, noise, osc, type Chain } from './soundCore'

/**
 * The three sounds the player hears most, built in layers like a real shooter: a bright transient, a body, a low
 * thump and a short noise tail. Every call detunes a little so a stream of identical shots never machine-guns.
 */

const rate = (spread: number) => 1 + (Math.random() * 2 - 1) * spread
const shootOk = makeLimiter(18)
const hitOk = makeLimiter(25)
const killOk = makeLimiter(30)

export function shoot(c: Chain, t: number) {
  if (!shootOk(t)) return
  const r = rate(0.08)
  noise(c, { at: t, dur: 0.012, peak: 0.22, filter: 'highpass', from: 5000 })
  osc(c, { type: Math.random() < 0.5 ? 'square' : 'sawtooth', from: 1000 * r, to: 240 * r, at: t, dur: 0.07, peak: 0.13 })
  osc(c, { type: 'sine', from: 170 * r, to: 52, at: t, dur: 0.11, peak: 0.3 })
  noise(c, { at: t + 0.005, dur: 0.14, peak: 0.07, filter: 'lowpass', from: 3200, to: 300 })
}

/** Consecutive hits within this many seconds climb the pitch ladder */
const HIT_RUN = 0.22
const hitRun = { n: 0, at: -99 }

/** The confirm tick: climbs a semitone per rapid hit (up to an octave), so a sustained spray sings upward */
export function hit(c: Chain, t: number, crit: boolean) {
  if (!hitOk(t)) return
  hitRun.n = t - hitRun.at < HIT_RUN ? Math.min(hitRun.n + 1, 12) : 0
  hitRun.at = t
  const up = 2 ** (hitRun.n / 12)
  osc(c, { type: 'triangle', from: (crit ? 2000 : 1400) * up * rate(0.03), to: 760 * up, at: t, dur: 0.035, peak: crit ? 0.15 : 0.09 })
  osc(c, { type: 'sine', from: 90 * up, to: 60, at: t, dur: 0.05, peak: 0.12 })
  if (crit) osc(c, { type: 'sine', from: 3100 * up, at: t + 0.01, dur: 0.14, peak: 0.07 })
}

const KIND_HZ: Record<EnemyKind, number> = { bug: 760, virus: 520, leak: 340, daemon: 190, worm: 880, spammer: 420, locker: 150, boss: 90 }

/** A kill: crunch + punch, a chime on the pentatonic that climbs with the streak, and for chains a boom and a riser */
export function kill(c: Chain, t: number, kind: EnemyKind, elite: boolean, streak: number, combo: number) {
  if (!killOk(t)) return
  const f = KIND_HZ[kind] * rate(0.05) * (1 + Math.min(streak, 200) / 200)
  osc(c, { type: 'sine', from: f * 1.8, to: f * 0.5, at: t, dur: elite ? 0.22 : 0.12, peak: elite ? 0.3 : 0.2 })
  osc(c, { type: 'square', from: f * 0.9, to: f * 0.25, at: t, dur: 0.08, peak: 0.08 })
  noise(c, { at: t, dur: 0.09, peak: 0.14, filter: 'bandpass', from: f * 3, to: f, q: 1.5 })
  osc(c, { type: 'sine', from: 120, to: 40, at: t, dur: 0.14, peak: 0.28 })
  const bell = chimeFreq(Math.floor(streak / 2)) * 2
  osc(c, { type: 'sine', from: bell, at: t + 0.015, dur: 0.3, peak: 0.1 })
  osc(c, { type: 'triangle', from: bell * 1.5, at: t + 0.03, dur: 0.2, peak: 0.04 })
  if (elite) osc(c, { type: 'sine', from: 110, to: 38, at: t, dur: 0.35, peak: 0.4 })
  if (combo >= 3) multi(c, t, combo)
}

/** 3+ kills inside 0.3 s: a sub boom that grows with the chain and a sparkle run that fans upward */
function multi(c: Chain, t: number, combo: number) {
  const k = Math.min(combo, 10) / 10
  osc(c, { type: 'sine', from: 95, to: 30, at: t, dur: 0.4, peak: 0.3 + 0.3 * k })
  noise(c, { at: t, dur: 0.3, peak: 0.15 + 0.15 * k, filter: 'lowpass', from: 2400, to: 120 })
  for (let i = 0; i < 4; i++) osc(c, { type: 'sine', from: chimeFreq(10 + i * 2) * 2, at: t + i * 0.035, dur: 0.22, peak: 0.07 })
}

import type { ArenaEvent } from './types'
import { chimeFreq, makeLimiter, noise, osc, type Chain } from './soundCore'
import { hit, kill, shoot } from './soundFeel'

const rate = (spread: number) => 1 + (Math.random() * 2 - 1) * spread
const enemyShotOk = makeLimiter(8)

/** The dopamine chime: a bell on the pentatonic that climbs with the streak, with a sparkle once at the top */
function chime(c: Chain, t: number, streak: number) {
  const f = chimeFreq(streak)
  osc(c, { type: 'sine', from: f, at: t, dur: 0.25, peak: 0.28 })
  osc(c, { type: 'triangle', from: f * 2, at: t, dur: 0.2, peak: 0.07 })
  if (streak >= 15) osc(c, { type: 'sine', from: f * 3, at: t + 0.04, dur: 0.18, peak: 0.07 })
}

function arp(c: Chain, t: number, notes: number[], gap: number, type: OscillatorType, dur: number, peak: number) {
  notes.forEach((f, i) => osc(c, { type, from: f, at: t + i * gap, dur, peak }))
}

function heart(c: Chain, t: number) {
  ;[261.63, 329.63, 392].forEach((f) => osc(c, { type: 'triangle', from: f, at: t, dur: 0.7, peak: 0.16, attack: 0.03 }))
}

function chest(c: Chain, t: number) {
  // Slot ticks that speed up for 1.6 s, then the jackpot
  for (let at = 0, gap = 0.16; at < 1.6; at += gap, gap = Math.max(0.04, gap * 0.9)) {
    osc(c, { type: 'square', from: 1800, to: 900, at: t + at, dur: 0.03, peak: 0.08 })
  }
  arp(c, t + 1.65, [523, 659, 784, 1047, 1319, 1568], 0.07, 'square', 0.35, 0.1)
  arp(c, t + 1.65, [523, 659, 784, 1047, 1319, 1568], 0.07, 'sine', 0.5, 0.12)
}

function hurt(c: Chain, t: number) {
  osc(c, { type: 'sine', from: 140, to: 45, at: t, dur: 0.25, peak: 0.5 })
  osc(c, { type: 'sawtooth', from: 180, to: 90, at: t, dur: 0.1, peak: 0.18 })
  noise(c, { at: t, dur: 0.1, peak: 0.2, filter: 'lowpass', from: 1200 })
}

function levelup(c: Chain, t: number) {
  arp(c, t, [523, 659, 784, 1047, 1319], 0.06, 'square', 0.25, 0.1)
  osc(c, { type: 'sine', from: 2093, to: 3136, at: t + 0.3, dur: 0.5, peak: 0.07, attack: 0.05 })
}

function boss(c: Chain, t: number, phase: 'warn' | 'spawn' | 'charge' | 'dead') {
  if (phase === 'warn') {
    for (let i = 0; i < 6; i++) osc(c, { type: 'square', from: i % 2 ? 620 : 880, at: t + i * 0.3, dur: 0.28, peak: 0.14, attack: 0.02 })
  } else if (phase === 'spawn') {
    ;[-18, 0, 18].forEach((d) => osc(c, { type: 'sawtooth', from: 220, to: 110, at: t, dur: 1.6, peak: 0.25, detune: d, attack: 0.05 }))
    noise(c, { at: t, dur: 1.2, peak: 0.25, filter: 'lowpass', from: 900, to: 120 })
  } else if (phase === 'charge') {
    osc(c, { type: 'sawtooth', from: 55, to: 80, at: t, dur: 0.9, peak: 0.3, attack: 0.2 })
    noise(c, { at: t, dur: 0.9, peak: 0.2, filter: 'lowpass', from: 200 })
  } else {
    arp(c, t, [262, 330, 392, 523], 0, 'triangle', 1.4, 0.18)
    for (let i = 0; i < 8; i++) osc(c, { type: 'sine', from: 1568 * 2 ** ((i % 4) / 4), at: t + 0.1 + i * 0.09, dur: 0.15, peak: 0.08 })
  }
}

function over(c: Chain, t: number, won: boolean) {
  if (won) arp(c, t, [523, 659, 784, 1047, 784, 1047, 1319], 0.14, 'square', 0.4, 0.12)
  else arp(c, t, [440, 392, 349, 330, 262], 0.22, 'sawtooth', 0.4, 0.12)
}

/** A ring of enemies closes in: an alarm sweeping up, twice */
function surge(c: Chain, t: number) {
  for (let i = 0; i < 2; i++) osc(c, { type: 'sawtooth', from: 300, to: 900, at: t + i * 0.45, dur: 0.42, peak: 0.16, attack: 0.05 })
  noise(c, { at: t, dur: 0.9, peak: 0.1, filter: 'bandpass', from: 400, to: 2400, q: 3 })
}

/** A weapon evolved: a huge stacked chord and a sparkle on top */
function evolve(c: Chain, t: number) {
  arp(c, t, [131, 196, 262, 330, 392, 523], 0, 'sawtooth', 1.6, 0.08)
  arp(c, t, [262, 392, 523, 659, 784], 0, 'sine', 2, 0.14)
  osc(c, { type: 'sine', from: 55, to: 40, at: t, dur: 1.2, peak: 0.45 })
  for (let i = 0; i < 10; i++) osc(c, { type: 'sine', from: 1568 * 2 ** ((i % 5) / 5), at: t + 0.2 + i * 0.07, dur: 0.2, peak: 0.07 })
}

/** The purge: a deep boom with a long tail */
function bomb(c: Chain, t: number) {
  osc(c, { type: 'sine', from: 120, to: 28, at: t, dur: 1.8, peak: 0.7 })
  noise(c, { at: t, dur: 2.2, peak: 0.45, filter: 'lowpass', from: 1800, to: 50 })
}

function enemyShot(c: Chain, t: number) {
  if (!enemyShotOk(t)) return
  osc(c, { type: 'triangle', from: 260 * rate(0.08), to: 160, at: t, dur: 0.08, peak: 0.07 })
}

/** Wood-digital crunch: a dull knock and a burst of bit-noise */
function crate(c: Chain, t: number) {
  osc(c, { type: 'square', from: 180, to: 70, at: t, dur: 0.1, peak: 0.16 })
  noise(c, { at: t, dur: 0.14, peak: 0.25, filter: 'bandpass', from: 1200, to: 400, q: 1 })
}

/** Reverse swell: rises into the reboot, then a bright pop */
function revive(c: Chain, t: number) {
  osc(c, { type: 'sawtooth', from: 80, to: 520, at: t, dur: 1, peak: 0.2, attack: 0.9 })
  noise(c, { at: t, dur: 1, peak: 0.2, filter: 'highpass', from: 400, to: 4000 })
  arp(c, t + 1, [523, 784, 1047], 0.06, 'triangle', 0.4, 0.14)
}

/** Plays the patch for one event; the caller has already checked that audio is live */
export function playEvent(c: Chain, e: ArenaEvent, streak = 0, combo = 1): void {
  const t = c.ctx.currentTime
  switch (e.type) {
    case 'shoot': return shoot(c, t)
    case 'hit': return hit(c, t, e.crit)
    case 'kill': return kill(c, t, e.kind, e.elite, streak, combo)
    case 'pickup':
      if (e.kind === 'heart') return heart(c, t)
      if (e.kind === 'magnet') return noise(c, { at: t, dur: 0.5, peak: 0.25, filter: 'bandpass', from: 300, to: 3500, q: 2 })
      return chime(c, t, e.streak)
    case 'chest': return chest(c, t)
    case 'hurt': return hurt(c, t)
    case 'levelup': return levelup(c, t)
    case 'zap': return noise(c, { at: t, dur: 0.18, peak: 0.25, filter: 'bandpass', from: 2400, q: 6 })
    case 'ping': return osc(c, { type: 'sine', from: 400, to: 1800, at: t, dur: 0.5, peak: 0.12, attack: 0.02 })
    case 'explode': return noise(c, { at: t, dur: 0.35, peak: 0.45, filter: 'lowpass', from: 1400, to: 90 })
    case 'boss': return boss(c, t, e.phase)
    case 'over': return over(c, t, e.won)
    case 'surge': return surge(c, t)
    case 'evolve': return evolve(c, t)
    case 'bomb': return bomb(c, t)
    case 'enemyShot': return enemyShot(c, t)
    case 'crate': return crate(c, t)
    case 'revive': return revive(c, t)
  }
}

export type Cue = 'streak' | 'heartbeat'

/** Sounds the HUD asks for, not the simulation */
export function playCue(c: Chain, name: Cue): void {
  const t = c.ctx.currentTime
  if (name === 'heartbeat') {
    // lub-dub: two low thumps
    osc(c, { type: 'sine', from: 70, to: 40, at: t, dur: 0.12, peak: 0.5 })
    osc(c, { type: 'sine', from: 60, to: 35, at: t + 0.16, dur: 0.14, peak: 0.35 })
    return
  }
  arp(c, t, [784, 988, 1175, 1568], 0.045, 'square', 0.18, 0.1)
  osc(c, { type: 'sawtooth', from: 220, to: 880, at: t, dur: 0.25, peak: 0.12 })
}

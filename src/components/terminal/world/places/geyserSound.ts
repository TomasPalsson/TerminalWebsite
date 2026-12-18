import { tone } from '../../../../utils/audio'
import { playGrain } from '../../../../utils/recordings'
import { heard } from './ptarmigansSound'
import { ready, wash } from './waterNoise'

/** How far off each of the geyser's sounds is still heard, metres: the simmering only by the rope, the column across the plain */
export const REACH = { simmer: 16, swell: 45, burst: 110 } as const

/** How loud the recorded spring is played by the pool's edge (springSound.ts plays it at 0.085 for somebody sitting in it) */
const SIMMER_GAIN = 0.07

/** The pool between eruptions: a moment of a real hot spring when that has been fetched, a few bubbles made of tones until then */
export function simmer(distance: number): void {
  const loud = heard(distance, REACH.simmer)
  const ctx = ready(loud)
  if (!ctx || playGrain('simmer', 1.8, { gain: SIMMER_GAIN * loud })) return
  const n = 2 + Math.floor(Math.random() * 3)
  for (let i = 0; i < n; i++) {
    const from = 240 + Math.random() * 260
    tone(ctx, { type: 'sine', from, to: from * 2, at: ctx.currentTime + i * (0.08 + Math.random() * 0.1), duration: 0.06, peak: 0.035 * loud })
  }
}

/** The dome swelling: the ground gives a low groan, and the water gulps */
export function swell(distance: number): void {
  const loud = heard(distance, REACH.swell)
  const ctx = ready(loud)
  if (!ctx) return
  tone(ctx, { type: 'sine', from: 46, to: 31, at: ctx.currentTime, duration: 1.7, peak: 0.2 * loud })
  wash(ctx, { at: 0.1, seconds: 1.6, peak: 0.05 * loud, rise: 1.1, from: 90, to: 260, kind: 'lowpass' })
  tone(ctx, { type: 'sine', from: 120, to: 300, at: ctx.currentTime + 1.2, duration: 0.25, peak: 0.07 * loud })
}

/**
 * The column: a thump as the bubble breaks, the roar of water and steam going up, and two seconds later the patter
 * of it all coming down again on wet stone. `power` is the burst's strength (geyserCycle's `Burst`).
 */
export function erupt(distance: number, power: number): void {
  const loud = heard(distance, REACH.burst) * (0.6 + 0.4 * power)
  const ctx = ready(loud)
  if (!ctx) return
  tone(ctx, { type: 'sine', from: 95, to: 38, at: ctx.currentTime, duration: 0.5, peak: 0.26 * loud })
  wash(ctx, { at: 0, seconds: 3.4, peak: 0.22 * loud, rise: 0.12, from: 420, to: 1500, width: 0.5 })
  wash(ctx, { at: 0.05, seconds: 4.2, peak: 0.1 * loud, rise: 0.4, from: 2600, to: 5200, width: 0.4, kind: 'highpass' })
  // What falls back: a long hiss with single heavy drops in it, only for somebody near enough to tell them apart
  wash(ctx, { at: 1.9, seconds: 3.6, peak: 0.12 * loud, rise: 0.9, from: 3800, to: 1900, width: 0.6 })
  if (distance > 30) return
  for (let i = 0; i < 16; i++) {
    const from = 500 + Math.random() * 1400
    tone(ctx, { type: 'sine', from, to: from * 0.5, at: ctx.currentTime + 2.2 + Math.random() * 2.6, duration: 0.05, peak: 0.03 * loud })
  }
}

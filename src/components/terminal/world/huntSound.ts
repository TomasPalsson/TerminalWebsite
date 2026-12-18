import { liveContext, tone } from '../../../utils/audio'
import { noteOf } from './huntRules'

/** A faint glassy ping that says a light is near: higher and a little louder the warmer it is */
export function ping(warmth: number) {
  const ctx = liveContext()
  if (!ctx) return
  const at = ctx.currentTime
  const from = 1320 + 660 * warmth
  tone(ctx, { type: 'sine', from, at, duration: 0.5, peak: 0.008 + 0.018 * warmth })
  tone(ctx, { type: 'sine', from: from * 2.01, at, duration: 0.25, peak: 0.003 + 0.006 * warmth })
}

/**
 * A light goes home: its own note of a scale that climbs with every one found, struck like glass, with the notes
 * below it rippling up first. The last one rings the whole chord.
 */
export function catchChime(found: number, total: number) {
  const ctx = liveContext()
  if (!ctx) return
  const at = ctx.currentTime
  const run = found >= total ? [1, 3, 5, 6, 8, 10, 12] : [Math.max(1, found - 2), Math.max(1, found - 1), found]
  run.forEach((n, i) => {
    const last = i === run.length - 1
    const f = noteOf(n)
    const when = at + i * 0.11
    tone(ctx, { type: 'sine', from: f, at: when, duration: last ? 2.4 : 0.9, peak: last ? 0.07 : 0.035 })
    tone(ctx, { type: 'sine', from: f * 2.76, at: when, duration: last ? 1.1 : 0.4, peak: last ? 0.018 : 0.008 })
  })
}

/** The lake's ice cracks: the long falling whistle that big ice sings with when it splits, and a knock */
export function iceSings() {
  const ctx = liveContext()
  if (!ctx) return
  const at = ctx.currentTime
  tone(ctx, { type: 'sine', from: 2600, to: 240, at, duration: 0.7, peak: 0.03 })
  tone(ctx, { type: 'sine', from: 1900, to: 160, at: at + 0.08, duration: 0.9, peak: 0.018 })
  tone(ctx, { type: 'triangle', from: 90, to: 55, at, duration: 0.18, peak: 0.05 })
}

import { liveContext, tone } from '../../../../utils/audio'

/** Barks and clicks carry about this far, metres */
export const EARSHOT = 40

/** 0 out of earshot … 1 beside you */
export const nearness = (distance: number) => Math.min(1, Math.max(0, 1 - distance / EARSHOT))

/** The short, hoarse grunt one of them gives as the herd moves off */
export function grunt(near: number) {
  try {
    const ctx = liveContext()
    if (!ctx || near <= 0) return
    const at = ctx.currentTime
    tone(ctx, { type: 'sawtooth', from: 170, to: 105, at, duration: 0.24, peak: 0.07 * near })
    tone(ctx, { type: 'triangle', from: 85, to: 60, at: at + 0.02, duration: 0.3, peak: 0.1 * near })
  } catch {
    // no audio here
  }
}

/** The click of a tendon over the bone in a reindeer's foot, at every step: how a herd keeps together in the dark */
export function click(near: number, pitch = 1) {
  try {
    const ctx = liveContext()
    if (!ctx || near <= 0) return
    tone(ctx, { type: 'square', from: 2300 * pitch, to: 1500 * pitch, at: ctx.currentTime, duration: 0.014, peak: 0.02 * near * near })
  } catch {
    // no audio here
  }
}

import { liveContext, tone } from '../../../../utils/audio'
import { sceneStore } from '../../sceneStore'
import { YELPS, YELP_EVERY } from './eagleMind'
import { heard } from './ptarmigansSound'

/** How far off a sea eagle's cry carries over water, metres */
export const REACH = 90
/** One yelp as [pitch at its start, pitch at its end] in Hz; the cry is a run of them, each a little lower and quicker to die */
export const YELP: [number, number] = [2300, 1750]

/** The cry of a white-tailed eagle: a run of thin, high yelps, like a small dog a long way off */
export function yelps(distance: number) {
  const loud = heard(distance, REACH)
  if (loud < 0.02 || !sceneStore.getState().sound) return
  const ctx = liveContext()
  if (!ctx || ctx.state !== 'running') return
  for (let k = 0; k < YELPS; k++) {
    const at = ctx.currentTime + 0.03 + k * YELP_EVERY
    const lower = 1 - k * 0.018
    tone(ctx, { type: 'triangle', from: YELP[0] * lower, to: YELP[1] * lower, at, duration: 0.11, peak: 0.09 * loud })
    tone(ctx, { type: 'sawtooth', from: YELP[0] * lower * 0.5, to: YELP[1] * lower * 0.5, at, duration: 0.09, peak: 0.02 * loud })
  }
}

import { liveContext, tone } from '../../../../utils/audio'
import { sceneStore } from '../../sceneStore'

/** The partials of a small cast bell against its strike note, how long each rings (seconds) and how loud it is */
const PARTIALS: [number, number, number][] = [[0.5, 5.5, 0.05], [1, 4.2, 0.11], [1.19, 3.0, 0.05], [1.5, 2.2, 0.035], [2, 1.7, 0.04], [2.74, 0.9, 0.018]]
/** The strike note of the churchyard bell: lower and softer than the ship's bell on the pier */
export const NOTE = 392

/** How loud the bell is from `distance` metres: full at the gate, gone by the far side of the fjord */
export const carried = (distance: number) => 1 / (1 + (Math.max(0, distance - 3) / 14) ** 2)

/** One stroke: a soft clap of the clapper and the bell's slow hum after it. `strength` 0..1, `delay` seconds from now. */
export function toll(strength = 1, distance = 0, delay = 0) {
  const ctx = sceneStore.getState().sound ? liveContext() : null
  const level = strength * carried(distance)
  if (!ctx || level < 0.02) return
  const at = ctx.currentTime + delay
  for (const [k, seconds, peak] of PARTIALS) tone(ctx, { type: 'sine', from: NOTE * k, at, duration: seconds * (0.6 + 0.4 * strength), peak: peak * level })
  // The clapper itself: short, and duller than the ring it starts
  tone(ctx, { type: 'triangle', from: NOTE * 4.1, to: NOTE * 2.2, at, duration: 0.07, peak: 0.03 * level })
}

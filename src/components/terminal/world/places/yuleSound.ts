import { liveContext, tone } from '../../../../utils/audio'
import { sceneStore } from '../../sceneStore'

/** How loud a slammed door is from `distance` metres: it carries across the yard to the cabin and a good way past */
export const carried = (distance: number) => 1 / (1 + (Math.max(0, distance - 2) / 16) ** 2)

/** A plank door flung shut in its frame: the thump of the wood, the rattle of the latch, the ring of the iron */
export function slam(distance: number) {
  const ctx = sceneStore.getState().sound ? liveContext() : null
  const level = carried(distance)
  if (!ctx || level < 0.03) return
  const at = ctx.currentTime
  tone(ctx, { type: 'triangle', from: 150, to: 48, at, duration: 0.22, peak: 0.34 * level })
  tone(ctx, { type: 'square', from: 420, to: 90, at, duration: 0.05, peak: 0.1 * level })
  tone(ctx, { type: 'triangle', from: 95, to: 60, at: at + 0.09, duration: 0.16, peak: 0.1 * level })
  tone(ctx, { type: 'sine', from: 1900, to: 1750, at: at + 0.02, duration: 0.3, peak: 0.012 * level })
}

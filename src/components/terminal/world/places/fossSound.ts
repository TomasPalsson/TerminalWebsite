import { sceneStore } from '../../sceneStore'
import { heard } from './ptarmigansSound'
import { ready, roar, type Roar } from './waterNoise'

/** How far off the fall is heard, metres */
export const REACH = 75
/** How loud it is for somebody standing in its spray */
const LOUD = 0.2
/** The fall's voice as bands of noise, [Hz, width, share]: the thunder of the plunge, the body of the water, the hiss of spray */
const BANDS: [number, number, number][] = [[110, 0.7, 1], [520, 0.5, 0.55], [2600, 0.4, 0.22]]

/**
 * The waterfall's roar. It is made of noise and goes on for as long as somebody is within earshot: `hear` is told
 * every frame how far off the listener is and to which side the fall lies (-1 left, 1 right), starts the roar when
 * there is something to hear, and lets it go when there is not or when sound is turned off.
 */
export class Voice {
  private bed: Roar | null = null

  hear(distance: number, side: number): void {
    const loud = heard(distance, REACH)
    if (!this.bed) {
      const ctx = ready(loud)
      if (!ctx) return
      this.bed = roar(ctx, BANDS)
    }
    const { ctx, level, side: pan } = this.bed
    const on = sceneStore.getState().sound
    level.gain.setTargetAtTime(on ? loud * LOUD : 0, ctx.currentTime, 0.3)
    pan?.pan.setTargetAtTime(Math.max(-1, Math.min(1, side)) * Math.min(1, distance / 12) * 0.7, ctx.currentTime, 0.2)
    if (loud <= 0 || !on) this.hush()
  }

  /** Lets the roar go: it is started again by the next `hear` that has something to hear */
  hush(): void {
    const bed = this.bed
    if (!bed) return
    this.bed = null
    bed.level.gain.setTargetAtTime(0, bed.ctx.currentTime, 0.15)
    setTimeout(() => bed.stop(), 900)
  }
}

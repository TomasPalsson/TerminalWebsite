import { liveContext, tone } from '../../../../utils/audio'
import { sceneStore } from '../../sceneStore'

let noise: AudioBuffer | null = null

function noiseOf(ctx: AudioContext): AudioBuffer {
  if (noise?.sampleRate === ctx.sampleRate) return noise
  noise = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate)
  const data = noise.getChannelData(0)
  for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1
  return noise
}

/** A burst of filtered noise that sweeps from one pitch to another and dies away */
function swish(ctx: AudioContext, { at = 0, seconds, level, from, to, q = 1 }: { at?: number; seconds: number; level: number; from: number; to: number; q?: number }) {
  const t = ctx.currentTime + at
  const [source, filter, gain] = [ctx.createBufferSource(), ctx.createBiquadFilter(), ctx.createGain()]
  source.buffer = noiseOf(ctx)
  source.loop = true
  filter.type = 'bandpass'
  filter.Q.value = q
  filter.frequency.setValueAtTime(from, t)
  filter.frequency.exponentialRampToValueAtTime(to, t + seconds)
  gain.gain.setValueAtTime(0.0001, t)
  gain.gain.exponentialRampToValueAtTime(level, t + Math.min(0.02, seconds / 4))
  gain.gain.exponentialRampToValueAtTime(0.0001, t + seconds)
  source.connect(filter)
  filter.connect(gain)
  gain.connect(ctx.destination)
  source.start(t, Math.random() * 0.5)
  source.stop(t + seconds + 0.02)
}

const sounding = () => sceneStore.getState().sound

/** Something hitting the water: a slap, a gulp of air, a few drops falling back. `size` is 0..1 */
export function splash(size = 0.6) {
  const ctx = sounding() ? liveContext() : null
  if (!ctx) return
  swish(ctx, { seconds: 0.25 + size * 0.25, level: 0.1 + size * 0.14, from: 2600, to: 500, q: 0.7 })
  tone(ctx, { type: 'sine', from: 320, to: 120, at: ctx.currentTime + 0.01, duration: 0.18, peak: 0.08 * size })
  for (let i = 0; i < 4; i++) swish(ctx, { at: 0.18 + Math.random() * 0.35, seconds: 0.04, level: 0.05, from: 3000 + Math.random() * 2500, to: 1800, q: 2 })
}

/** A cast line singing through the air */
export function whirr() {
  const ctx = sounding() ? liveContext() : null
  if (ctx) swish(ctx, { seconds: 0.5, level: 0.08, from: 700, to: 3200, q: 2.5 })
}

/** A fish landing on cold boards: a wet slap and some flapping */
export function flop() {
  const ctx = sounding() ? liveContext() : null
  if (!ctx) return
  swish(ctx, { seconds: 0.08, level: 0.2, from: 900, to: 350, q: 0.8 })
  for (let i = 1; i < 5; i++) swish(ctx, { at: i * 0.16 + Math.random() * 0.05, seconds: 0.05, level: 0.12 / i, from: 1200, to: 500, q: 1.2 })
}

/** The ship's bell: a struck bronze, partials that do not line up, ringing for a few seconds */
export function bell() {
  const ctx = sounding() ? liveContext() : null
  if (!ctx) return
  const t = ctx.currentTime
  ;[[1, 3.6, 0.16], [2.01, 2.6, 0.08], [2.76, 2.0, 0.07], [4.07, 1.2, 0.04], [5.43, 0.7, 0.025]].forEach(([k, seconds, peak]) => tone(ctx, { type: 'sine', from: 590 * k, at: t, duration: seconds, peak }))
  swish(ctx, { seconds: 0.05, level: 0.15, from: 4000, to: 3000, q: 1 })
}

import { liveContext, tone } from '../../../../utils/audio'
import { playGrain, playRecording } from '../../../../utils/recordings'
import { sceneStore } from '../../sceneStore'

let noise: AudioBuffer | null = null
function noiseOf(ctx: AudioContext): AudioBuffer {
  if (noise?.sampleRate === ctx.sampleRate) return noise
  noise = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate)
  const data = noise.getChannelData(0)
  for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1
  return noise
}

/** Filtered noise that fades: the wash of water */
function wash(ctx: AudioContext, at: number, seconds: number, level: number, from: number, to: number) {
  const t = ctx.currentTime + at
  const [source, filter, gain] = [ctx.createBufferSource(), ctx.createBiquadFilter(), ctx.createGain()]
  source.buffer = noiseOf(ctx)
  source.loop = true
  filter.type = 'bandpass'
  filter.Q.value = 0.9
  filter.frequency.setValueAtTime(from, t)
  filter.frequency.exponentialRampToValueAtTime(to, t + seconds)
  gain.gain.setValueAtTime(0.0001, t)
  gain.gain.exponentialRampToValueAtTime(level, t + 0.03)
  gain.gain.exponentialRampToValueAtTime(0.0001, t + seconds)
  source.connect(filter)
  filter.connect(gain)
  gain.connect(ctx.destination)
  source.start(t, Math.random() * 0.5)
  source.stop(t + seconds + 0.05)
}

/** A hand slapped into the water: a thump, a wash, then drops falling back */
export function splash(size = 1) {
  if (!sceneStore.getState().sound) return
  const ctx = liveContext()
  if (!ctx) return
  const t = ctx.currentTime
  tone(ctx, { type: 'sine', from: 210, to: 70, at: t, duration: 0.2, peak: 0.16 * size })
  wash(ctx, 0, 0.55, 0.11 * size, 2200, 700)
  for (let i = 0; i < 5; i++) tone(ctx, { type: 'sine', from: 900 + Math.random() * 900, to: 500, at: t + 0.12 + i * 0.09 + Math.random() * 0.05, duration: 0.07, peak: 0.03 })
}

/** How loud the recorded drop and the recorded spring are played, to sit where the made ones did */
const [DRIP_GAIN, SIMMER_GAIN] = [0.05, 0.085]

/** One drop falling into the pool: a real one when it has been fetched */
export function drip() {
  const ctx = sceneStore.getState().sound ? liveContext() : null
  if (!ctx || playRecording('drip', { gain: DRIP_GAIN, spread: 0.12 })) return
  const from = 1100 + Math.random() * 700
  tone(ctx, { type: 'sine', from, to: from * 0.55, at: ctx.currentTime, duration: 0.09, peak: 0.035 })
}

/** A few bubbles breaking at the surface: a moment of a real hot spring when it has been fetched */
export function bubbles() {
  const ctx = sceneStore.getState().sound ? liveContext() : null
  if (!ctx || playGrain('simmer', 1.6, { gain: SIMMER_GAIN })) return
  const n = 2 + Math.floor(Math.random() * 4)
  for (let i = 0; i < n; i++) {
    const from = 260 + Math.random() * 300
    tone(ctx, { type: 'sine', from, to: from * 2.1, at: ctx.currentTime + i * (0.07 + Math.random() * 0.1), duration: 0.06, peak: 0.04 })
  }
  wash(ctx, 0, 0.5, 0.012, 500, 300)
}

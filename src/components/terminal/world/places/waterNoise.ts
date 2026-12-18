import { liveContext } from '../../../../utils/audio'
import { sceneStore } from '../../sceneStore'

/**
 * Water made of noise, for the geyser and the waterfall: a second of white noise kept for as long as the page
 * lives, and two ways of hearing it through a filter.
 */

let hiss: AudioBuffer | null = null

function noise(ctx: AudioContext): AudioBuffer {
  if (hiss && hiss.sampleRate === ctx.sampleRate) return hiss
  hiss = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate)
  const data = hiss.getChannelData(0)
  for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1
  return hiss
}

/** The audio clock, if sound is on and something as loud as `loud` is worth making */
export function ready(loud: number): AudioContext | null {
  if (loud < 0.02 || !sceneStore.getState().sound) return null
  const ctx = liveContext()
  return ctx && ctx.state === 'running' ? ctx : null
}

/** One swell of filtered noise */
export type Wash = {
  /** Seconds from now, and how long it lasts */
  at: number
  seconds: number
  peak: number
  /** Seconds it takes to come up */
  rise: number
  /** The band it is heard through, where it starts and where it ends, Hz */
  from: number
  to: number
  width?: number
  kind?: BiquadFilterType
}

/** Noise through a band that moves, swelled up and let die: a rush of water or of steam */
export function wash(ctx: AudioContext, { at, seconds, peak, rise, from, to, width = 0.8, kind = 'bandpass' }: Wash): void {
  const t = ctx.currentTime + at
  const [source, filter, gain] = [ctx.createBufferSource(), ctx.createBiquadFilter(), ctx.createGain()]
  source.buffer = noise(ctx)
  source.loop = true
  filter.type = kind
  filter.Q.value = width
  filter.frequency.setValueAtTime(from, t)
  filter.frequency.exponentialRampToValueAtTime(to, t + seconds)
  gain.gain.setValueAtTime(0.0001, t)
  gain.gain.exponentialRampToValueAtTime(Math.max(peak, 0.0002), t + rise)
  gain.gain.exponentialRampToValueAtTime(0.0001, t + seconds)
  source.connect(filter)
  filter.connect(gain)
  gain.connect(ctx.destination)
  source.start(t, Math.random())
  source.stop(t + seconds + 0.05)
}

/** Something that goes on sounding: the caller moves `level` and `side`, and stops it for good */
export type Roar = { ctx: AudioContext; level: GainNode; side: StereoPannerNode | null; stop: () => void }

/** Noise that never ends, silent to begin with, heard through each of `bands` ([Hz, width, share of the whole]) at once */
export function roar(ctx: AudioContext, bands: [number, number, number][]): Roar {
  const [source, level] = [ctx.createBufferSource(), ctx.createGain()]
  source.buffer = noise(ctx)
  source.loop = true
  level.gain.value = 0
  const side = typeof ctx.createStereoPanner === 'function' ? ctx.createStereoPanner() : null
  for (const [hz, width, share] of bands) {
    const [filter, part] = [ctx.createBiquadFilter(), ctx.createGain()]
    filter.type = 'bandpass'
    filter.frequency.value = hz
    filter.Q.value = width
    part.gain.value = share
    source.connect(filter)
    filter.connect(part)
    part.connect(level)
  }
  level.connect(side ?? ctx.destination)
  side?.connect(ctx.destination)
  source.start()
  return {
    ctx,
    level,
    side,
    stop: () => {
      source.stop()
      level.disconnect()
      side?.disconnect()
    },
  }
}

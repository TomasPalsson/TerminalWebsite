import { liveContext } from '../../../../utils/audio'
import { sceneStore } from '../../sceneStore'

/** How much of the covey reaches somebody `distance` metres off: all of it underfoot, nothing past `reach` */
export const heard = (distance: number, reach: number) => {
  const t = Math.min(1, Math.max(0, 1 - distance / reach))
  return t * t
}

/** Sound only if the visitor has it on, the browser allows it, and the birds are near enough to hear */
function ready(loud: number): AudioContext | null {
  if (loud < 0.02 || !sceneStore.getState().sound) return null
  return liveContext()
}

let hiss: AudioBuffer | null = null

function noise(ctx: AudioContext): AudioBuffer {
  if (hiss && hiss.sampleRate === ctx.sampleRate) return hiss
  hiss = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate)
  const data = hiss.getChannelData(0)
  for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1
  return hiss
}

/** Something that sounds all the time, chopped into beats `rate` times a second and swelled up and away again */
function chopped(ctx: AudioContext, source: AudioScheduledSourceNode, o: { rate: number; at: number; length: number; peak: number; through: number; width: number }) {
  const beat = ctx.createOscillator()
  const depth = ctx.createGain()
  const chop = ctx.createGain()
  const band = ctx.createBiquadFilter()
  const swell = ctx.createGain()
  beat.type = 'square'
  beat.frequency.value = o.rate
  depth.gain.value = 0.5
  chop.gain.value = 0.5
  band.type = 'bandpass'
  band.frequency.value = o.through
  band.Q.value = o.width
  swell.gain.setValueAtTime(0.0001, o.at)
  swell.gain.exponentialRampToValueAtTime(o.peak, o.at + Math.min(0.08, o.length * 0.2))
  swell.gain.exponentialRampToValueAtTime(0.0001, o.at + o.length)
  beat.connect(depth)
  depth.connect(chop.gain)
  source.connect(chop)
  chop.connect(band)
  band.connect(swell)
  swell.connect(ctx.destination)
  for (const node of [source, beat]) {
    node.start(o.at)
    node.stop(o.at + o.length + 0.05)
  }
}

/** A covey going up: the drumming of short stiff wings, several birds a little out of step, gone in a second or two */
export function whirr(distance: number, birds: number) {
  const loud = heard(distance, 45)
  const ctx = ready(loud)
  if (!ctx) return
  for (let i = 0; i < Math.min(birds, 4); i++) {
    const air = ctx.createBufferSource()
    air.buffer = noise(ctx)
    air.loop = true
    chopped(ctx, air, { rate: 12.5 + i * 1.7, at: ctx.currentTime + i * 0.07, length: 1.5 + i * 0.15, peak: 0.13 * loud, through: 420 - i * 50, width: 0.8 })
  }
}

/** The rjúpa's call as it flies: a dry, creaking rattle like a stick drawn along a fence, then two or three short ones */
export function rattle(distance: number, pitch = 1) {
  const loud = heard(distance, 70)
  const ctx = ready(loud)
  if (!ctx) return
  let at = ctx.currentTime
  for (const length of [0.5, 0.14, 0.14, 0.16]) {
    const voice = ctx.createOscillator()
    voice.type = 'sawtooth'
    voice.frequency.setValueAtTime(190 * pitch, at)
    voice.frequency.exponentialRampToValueAtTime(150 * pitch, at + length)
    chopped(ctx, voice, { rate: 34, at, length, peak: 0.09 * loud, through: 1250, width: 1.6 })
    at += length + 0.09
  }
}

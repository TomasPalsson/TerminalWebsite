import { liveContext } from '../../../../utils/audio'
import { sceneStore } from '../../sceneStore'
import { heard } from './ptarmigansSound'

/** How far off a puffin's wings and its voice are still heard, metres: neither carries */
export const REACH = { whirr: 28, growl: 16 } as const

/** The growl from the burrow as [seconds long, pitch at the start, pitch at the end]: a long falling one and a short one after it */
export const GROWL: [number, number, number][] = [[0.75, 128, 82], [0.3, 104, 78]]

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

type Shape = { rate: number; at: number; length: number; peak: number; through: number; width: number }

/** Something that sounds all the time, cut into beats `rate` times a second, heard through a narrow band, swelled up and let die */
function beaten(ctx: AudioContext, source: AudioScheduledSourceNode, o: Shape) {
  const [beat, depth, cut, band, swell] = [ctx.createOscillator(), ctx.createGain(), ctx.createGain(), ctx.createBiquadFilter(), ctx.createGain()]
  beat.frequency.value = o.rate
  depth.gain.value = 0.5
  cut.gain.value = 0.5
  band.type = 'bandpass'
  band.frequency.value = o.through
  band.Q.value = o.width
  swell.gain.setValueAtTime(0.0001, o.at)
  swell.gain.exponentialRampToValueAtTime(o.peak, o.at + Math.min(0.1, o.length * 0.25))
  swell.gain.exponentialRampToValueAtTime(0.0001, o.at + o.length)
  beat.connect(depth)
  depth.connect(cut.gain)
  source.connect(cut)
  cut.connect(band)
  band.connect(swell)
  swell.connect(ctx.destination)
  for (const node of [source, beat]) {
    node.start(o.at)
    node.stop(o.at + o.length + 0.05)
  }
}

/** One puffin going off its ledge: small wings beating very fast, thin and soon gone */
export function whirr(distance: number) {
  const loud = heard(distance, REACH.whirr)
  const ctx = ready(loud)
  if (!ctx) return
  const air = ctx.createBufferSource()
  air.buffer = noise(ctx)
  air.loop = true
  beaten(ctx, air, { rate: 7.5, at: ctx.currentTime, length: 1.3, peak: 0.1 * loud, through: 640, width: 1.1 })
}

/** The voice from down the burrow: a low creaking growl, like a small saw a long way off */
export function growl(distance: number, pitch = 1) {
  const loud = heard(distance, REACH.growl)
  const ctx = ready(loud)
  if (!ctx) return
  let at = ctx.currentTime + 0.15
  for (const [length, from, to] of GROWL) {
    const voice = ctx.createOscillator()
    voice.type = 'sawtooth'
    voice.frequency.setValueAtTime(from * pitch, at)
    voice.frequency.exponentialRampToValueAtTime(to * pitch, at + length)
    beaten(ctx, voice, { rate: 26, at, length, peak: 0.07 * loud, through: 520, width: 1.2 })
    at += length + 0.12
  }
}

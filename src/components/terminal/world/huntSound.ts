import { liveContext, tone } from '../../../utils/audio'
import { noteOf, pingPitch } from './huntRules'

/**
 * A faint glassy ping that says a light is near: an octave higher and louder from the edge of the range to right on
 * it. Measured off line: about -42 dB(A) at the edge and -34 hot, so the edge sits under the music and hot is heard
 * over it.
 */
export function ping(warmth: number) {
  const ctx = liveContext()
  if (!ctx) return
  const at = ctx.currentTime
  const from = pingPitch(warmth)
  tone(ctx, { type: 'sine', from, at, duration: 0.45, peak: 0.018 + 0.03 * warmth })
  tone(ctx, { type: 'sine', from: from * 2.76, at, duration: 0.14, peak: 0.004 + 0.008 * warmth })
}

/**
 * A light goes home: its own note of a scale that climbs with every one found, struck like glass, with the notes
 * below it rippling up first. The last one rings the whole chord.
 */
export function catchChime(found: number, total: number) {
  const ctx = liveContext()
  if (!ctx) return
  const at = ctx.currentTime
  const run = found >= total ? [1, 3, 5, 6, 8, 10, 12] : [Math.max(1, found - 2), Math.max(1, found - 1), found]
  run.forEach((n, i) => {
    const last = i === run.length - 1
    const f = noteOf(n)
    const when = at + i * 0.11
    tone(ctx, { type: 'sine', from: f, at: when, duration: last ? 2.4 : 0.9, peak: last ? 0.08 : 0.035 })
    tone(ctx, { type: 'sine', from: f * 2.76, at: when, duration: last ? 1.1 : 0.4, peak: last ? 0.018 : 0.008 })
  })
}

/** A quarter of a second of noise that dies away, made once per audio context: the snap at the start of a crack */
const snaps = new WeakMap<BaseAudioContext, AudioBuffer>()
function snapOf(ctx: AudioContext): AudioBuffer {
  const made = snaps.get(ctx)
  if (made) return made
  const length = Math.floor(ctx.sampleRate * 0.25)
  const buffer = ctx.createBuffer(1, length, ctx.sampleRate)
  const data = buffer.getChannelData(0)
  for (let i = 0; i < length; i++) data[i] = (Math.random() * 2 - 1) * Math.exp(-i / (ctx.sampleRate * 0.035))
  snaps.set(ctx, buffer)
  return buffer
}

/** The snap of ice giving way, through a band around `centre` Hz */
function snap(ctx: AudioContext, at: number, centre: number, level: number) {
  const source = ctx.createBufferSource()
  source.buffer = snapOf(ctx)
  const band = ctx.createBiquadFilter()
  band.type = 'bandpass'
  band.frequency.value = centre
  band.Q.value = 0.9
  const gain = ctx.createGain()
  gain.gain.value = level
  source.connect(band).connect(gain).connect(ctx.destination)
  source.start(at)
}

/** The lake's ice cracks: a sharp snap, then the long falling whistle big ice sings with when it splits, and a knock */
export function iceSings() {
  const ctx = liveContext()
  if (!ctx) return
  const at = ctx.currentTime
  snap(ctx, at, 2200, 0.35)
  tone(ctx, { type: 'sine', from: 2600, to: 240, at: at + 0.03, duration: 0.7, peak: 0.03 })
  tone(ctx, { type: 'sine', from: 1900, to: 160, at: at + 0.1, duration: 0.9, peak: 0.018 })
  tone(ctx, { type: 'triangle', from: 150, to: 70, at, duration: 0.2, peak: 0.06 })
}

/** The third crack breaks it: a deeper snap, and shards of ice tinkling down on what is left */
export function iceBreaks() {
  const ctx = liveContext()
  if (!ctx) return
  const at = ctx.currentTime
  snap(ctx, at, 1400, 0.7)
  snap(ctx, at + 0.07, 3200, 0.3)
  tone(ctx, { type: 'triangle', from: 120, to: 55, at, duration: 0.3, peak: 0.07 })
  // The shards land a little apart, each its own high glassy note
  ;[3520, 4186, 2960, 3951, 3136].forEach((f, i) => tone(ctx, { type: 'sine', from: f, at: at + 0.55 + i * 0.09 + (i % 2) * 0.04, duration: 0.18, peak: 0.012 }))
}

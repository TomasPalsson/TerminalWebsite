import { liveContext } from '../../../../utils/audio'
import { playRecording, type RecordingKey } from '../../../../utils/recordings'
import type { HorseSound } from './horsesWander'

let noise: AudioBuffer | null = null
function noiseOf(ctx: AudioContext): AudioBuffer {
  if (noise?.sampleRate === ctx.sampleRate) return noise
  noise = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate)
  const data = noise.getChannelData(0)
  for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1
  return noise
}

type Burst = { at: number; seconds: number; level: number; from: number; to: number; q: number; type?: BiquadFilterType }

/** Air through a filter that sweeps: the breath in a snort and the bite in a crunch */
function burst(ctx: AudioContext, out: AudioNode, { at, seconds, level, from, to, q, type = 'bandpass' }: Burst) {
  const t = ctx.currentTime + at
  const [source, filter, gain] = [ctx.createBufferSource(), ctx.createBiquadFilter(), ctx.createGain()]
  source.buffer = noiseOf(ctx)
  source.loop = true
  filter.type = type
  filter.Q.value = q
  filter.frequency.setValueAtTime(from, t)
  filter.frequency.exponentialRampToValueAtTime(to, t + seconds)
  gain.gain.setValueAtTime(0.0001, t)
  gain.gain.exponentialRampToValueAtTime(level, t + Math.min(0.02, seconds / 3))
  gain.gain.exponentialRampToValueAtTime(0.0001, t + seconds)
  source.connect(filter).connect(gain).connect(out)
  source.start(t, Math.random() * 0.5)
  source.stop(t + seconds + 0.03)
}

/** Blown through the nose, twice, the second shorter */
function snort(ctx: AudioContext, out: AudioNode) {
  burst(ctx, out, { at: 0, seconds: 0.34, level: 0.5, from: 1500, to: 420, q: 0.9 })
  burst(ctx, out, { at: 0.02, seconds: 0.3, level: 0.22, from: 260, to: 120, q: 1.2, type: 'lowpass' })
  burst(ctx, out, { at: 0.4, seconds: 0.22, level: 0.34, from: 1250, to: 520, q: 0.9 })
}

/** A bite into something crisp: a few dull cracks and the wet crush after */
function crunch(ctx: AudioContext, out: AudioNode) {
  for (let i = 0; i < 4; i++) {
    const at = i * 0.035 + Math.random() * 0.02
    burst(ctx, out, { at, seconds: 0.05, level: 0.5 - i * 0.07, from: 2600 + Math.random() * 1400, to: 900, q: 1.3 })
  }
  burst(ctx, out, { at: 0.04, seconds: 0.2, level: 0.18, from: 700, to: 300, q: 0.7 })
}

/** A whinny: a shaky voice that leaps up, hangs and trails off down, through two vowel-like filters */
function neigh(ctx: AudioContext, out: AudioNode) {
  const t = ctx.currentTime
  const voice = ctx.createOscillator()
  const shake = ctx.createOscillator()
  const depth = ctx.createGain()
  const [vowelA, vowelB] = [ctx.createBiquadFilter(), ctx.createBiquadFilter()]
  const level = ctx.createGain()
  voice.type = 'sawtooth'
  voice.frequency.setValueAtTime(480, t)
  voice.frequency.exponentialRampToValueAtTime(1150, t + 0.28)
  voice.frequency.setValueAtTime(1150, t + 0.3)
  voice.frequency.exponentialRampToValueAtTime(1000, t + 0.75)
  voice.frequency.exponentialRampToValueAtTime(330, t + 1.5)
  shake.frequency.value = 26
  depth.gain.value = 55
  vowelA.type = 'bandpass'
  vowelA.frequency.value = 950
  vowelA.Q.value = 2.5
  vowelB.type = 'bandpass'
  vowelB.frequency.value = 2400
  vowelB.Q.value = 3
  level.gain.setValueAtTime(0.0001, t)
  level.gain.exponentialRampToValueAtTime(0.5, t + 0.12)
  level.gain.setValueAtTime(0.5, t + 0.7)
  level.gain.exponentialRampToValueAtTime(0.0001, t + 1.55)
  shake.connect(depth).connect(voice.frequency)
  voice.connect(vowelA).connect(level)
  voice.connect(vowelB).connect(level)
  level.connect(out)
  voice.start(t)
  shake.start(t)
  voice.stop(t + 1.6)
  shake.stop(t + 1.6)
  burst(ctx, out, { at: 0, seconds: 0.5, level: 0.1, from: 2800, to: 1800, q: 0.8 })
}

const VOICES: Record<HorseSound, (ctx: AudioContext, out: AudioNode) => void> = { snort, neigh, crunch }
const LOUDNESS: Record<HorseSound, number> = { snort: 0.5, neigh: 0.28, crunch: 0.55 }

/** The real horse for each sound, and how loud to play it so it sits where the made one did */
const RECORDED: Record<HorseSound, [RecordingKey, number]> = { snort: ['snort', 0.14], neigh: ['neigh', 0.3], crunch: ['chew', 0.13] }

/** Plays one horse sound; `near` is 0 (far) to 1 (at your shoulder). A recording when it has arrived, made from noise until then */
export function playHorse(sound: HorseSound, near = 1) {
  try {
    const [key, gain] = RECORDED[sound]
    if (playRecording(key, { gain: gain * near })) return
    const ctx = liveContext()
    if (!ctx) return
    const out = ctx.createGain()
    out.gain.value = LOUDNESS[sound] * near
    out.connect(ctx.destination)
    VOICES[sound](ctx, out)
  } catch {
    // no audio here
  }
}

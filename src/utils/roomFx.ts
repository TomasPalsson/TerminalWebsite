import { liveContext, tone } from './audio'
import { playRecording } from './recordings'

/** Short sounds for the things in the room, each built from a few notes and puffs of noise */

type Puff = { at?: number; seconds: number; level: number; freq: number; q?: number; type?: BiquadFilterType; to?: number }

let noise: AudioBuffer | null = null
function noiseOf(ctx: AudioContext): AudioBuffer {
  if (noise?.sampleRate === ctx.sampleRate) return noise
  noise = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate)
  const data = noise.getChannelData(0)
  for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1
  return noise
}

/** Filtered noise that dies away: the air and scrape in a sound */
function puff(ctx: AudioContext, { at = 0, seconds, level, freq, q = 1, type = 'bandpass', to }: Puff) {
  const t = ctx.currentTime + at
  const source = ctx.createBufferSource()
  const filter = ctx.createBiquadFilter()
  const gain = ctx.createGain()
  source.buffer = noiseOf(ctx)
  source.loop = true
  filter.type = type
  filter.Q.value = q
  filter.frequency.setValueAtTime(freq, t)
  if (to) filter.frequency.exponentialRampToValueAtTime(to, t + seconds)
  gain.gain.setValueAtTime(0.0001, t)
  gain.gain.exponentialRampToValueAtTime(level, t + Math.min(0.01, seconds / 4))
  gain.gain.exponentialRampToValueAtTime(0.0001, t + seconds)
  source.connect(filter)
  filter.connect(gain)
  gain.connect(ctx.destination)
  source.start(t, Math.random() * 0.5)
  source.stop(t + seconds + 0.02)
}

type Note = { from: number; to?: number; at?: number; seconds: number; level: number; type?: OscillatorType }
const note = (ctx: AudioContext, { from, to, at = 0, seconds, level, type = 'sine' }: Note) =>
  tone(ctx, { type, from, to, at: ctx.currentTime + at, duration: seconds, peak: level })

/** Struck metal or glass: partials that do not line up */
const ring = (ctx: AudioContext, base: number, seconds: number, level: number, at = 0) =>
  [1, 2.76, 5.4].forEach((k, i) => note(ctx, { from: base * k, at, seconds: seconds / (i + 1), level: level / (i * 2 + 1) }))

const times = (n: number, each: (i: number) => void) => Array.from({ length: n }, (_, i) => each(i))

/** How loud a recorded step is played, to sit where the made one did */
const STEP_GAIN = 0.04

const SOUNDS = {
  thud: (ctx: AudioContext) => {
    note(ctx, { from: 150, to: 55, seconds: 0.16, level: 0.22 })
    puff(ctx, { seconds: 0.06, level: 0.12, freq: 420 })
  },
  tap: (ctx: AudioContext) => {
    note(ctx, { from: 260, to: 130, seconds: 0.07, level: 0.09 })
    puff(ctx, { seconds: 0.03, level: 0.07, freq: 1100 })
  },
  clink: (ctx: AudioContext) => ring(ctx, 1500 + Math.random() * 500, 0.5, 0.09),
  click: (ctx: AudioContext) => times(2, (i) => puff(ctx, { at: i * 0.05, seconds: 0.025, level: 0.22, freq: 2600 - i * 900, q: 3 })),
  whoosh: (ctx: AudioContext) => puff(ctx, { seconds: 0.35, level: 0.12, freq: 400, to: 1800, q: 0.8 }),
  sip: (ctx: AudioContext) => {
    puff(ctx, { seconds: 0.55, level: 0.1, freq: 900, to: 2600, q: 5 })
    note(ctx, { from: 190, to: 110, at: 0.65, seconds: 0.12, level: 0.1 })
  },
  pour: (ctx: AudioContext) => {
    puff(ctx, { seconds: 1.3, level: 0.06, freq: 900, to: 2200, q: 2 })
    times(9, (i) => note(ctx, { from: 320 + i * 45 + Math.random() * 60, to: 620 + i * 50, at: i * 0.13, seconds: 0.07, level: 0.05 }))
  },
  crunch: (ctx: AudioContext) => times(9, (i) => puff(ctx, { at: i * 0.035 + Math.random() * 0.02, seconds: 0.03, level: 0.16, freq: 1800 + Math.random() * 2500, q: 2 })),
  shutter: (ctx: AudioContext) => {
    times(2, (i) => puff(ctx, { at: i * 0.11, seconds: 0.035, level: 0.3, freq: 3200 - i * 1400, q: 1.5 }))
    puff(ctx, { at: 0.2, seconds: 0.5, level: 0.04, freq: 2400, q: 6 })
  },
  page: (ctx: AudioContext) => puff(ctx, { seconds: 0.28, level: 0.14, freq: 2400, to: 5200, q: 0.7 }),
  leaves: (ctx: AudioContext) => times(6, (i) => puff(ctx, { at: i * 0.06, seconds: 0.09, level: 0.05, freq: 4200 + Math.random() * 2400, q: 0.8 })),
  squeak: (ctx: AudioContext) => note(ctx, { from: 900, to: 1500, seconds: 0.14, level: 0.05, type: 'triangle' }),
  beep: (ctx: AudioContext) => note(ctx, { from: 1850, seconds: 0.16, level: 0.06, type: 'square' }),
  gallop: (ctx: AudioContext) => [0, 0.11, 0.22, 0.46, 0.57, 0.68].forEach((at) => puff(ctx, { at, seconds: 0.05, level: 0.3, freq: 760 + Math.random() * 180, q: 6 })),
  knock: (ctx: AudioContext) => [0, 0.17, 0.34].forEach((at) => {
    note(ctx, { from: 210, to: 120, at, seconds: 0.09, level: 0.25 })
    puff(ctx, { at, seconds: 0.03, level: 0.2, freq: 900 })
  }),
  alarm: (ctx: AudioContext) => times(22, (i) => ring(ctx, i % 2 ? 2150 : 1980, 0.09, 0.07, i * 0.065)),
  phone: (ctx: AudioContext) => [0, 1.1].forEach((start) => times(13, (i) => ring(ctx, i % 2 ? 1180 : 1420, 0.12, 0.06, start + i * 0.05))),
  strum: (ctx: AudioContext) => [392, 261.6, 329.6, 440].forEach((from, i) => {
    note(ctx, { from, at: i * 0.045, seconds: 1.5, level: 0.1, type: 'triangle' })
    note(ctx, { from: from * 2, at: i * 0.045, seconds: 0.6, level: 0.035 })
  }),
  whistle: (ctx: AudioContext) => {
    note(ctx, { from: 900, to: 2350, seconds: 1.6, level: 0.05 })
    puff(ctx, { seconds: 1.7, level: 0.07, freq: 3000, to: 6000, q: 1 })
  },
  flare: (ctx: AudioContext) => {
    puff(ctx, { seconds: 1.1, level: 0.25, freq: 240, to: 900, q: 0.6 })
    times(10, () => puff(ctx, { at: Math.random(), seconds: 0.02, level: 0.25, freq: 2600, q: 2 }))
  },
  drive: (ctx: AudioContext) => times(14, (i) => puff(ctx, { at: i * 0.07 + (i % 3) * 0.015, seconds: 0.035, level: 0.13, freq: 480 + (i % 4) * 160, q: 7 })),
  fans: (ctx: AudioContext) => puff(ctx, { seconds: 2.2, level: 0.12, freq: 300, to: 1100, q: 1.4 }),
  curtain: (ctx: AudioContext) => times(12, (i) => puff(ctx, { at: i * 0.06, seconds: 0.09, level: 0.08, freq: 1500 + i * 120, q: 1.2 })),
  crunchSnow: (ctx: AudioContext) => {
    // A real foot in real snow once it has been fetched; until then, noise
    if (playRecording('step', { gain: STEP_GAIN, spread: 0.08 })) return
    puff(ctx, { seconds: 0.11, level: 0.075, freq: 900 + Math.random() * 300, to: 420, q: 0.8 })
    times(5, (i) => puff(ctx, { at: 0.015 + i * 0.017, seconds: 0.02, level: 0.05 + Math.random() * 0.04, freq: 2600 + Math.random() * 2600, q: 1.6 }))
  },
  chime: (ctx: AudioContext) => [523.3, 659.3, 784].forEach((from, i) => ring(ctx, from, 1.4, 0.06, i * 0.09)),
  blip: (ctx: AudioContext) => note(ctx, { from: 460, seconds: 0.05, level: 0.06, type: 'square' }),
  blop: (ctx: AudioContext) => note(ctx, { from: 230, seconds: 0.05, level: 0.06, type: 'square' }),
  buzz: (ctx: AudioContext) => note(ctx, { from: 120, seconds: 0.32, level: 0.06, type: 'square' }),
} satisfies Record<string, (ctx: AudioContext) => void>

export type RoomFx = keyof typeof SOUNDS

/** Plays one of the room's short sounds */
export function playFx(name: RoomFx): void {
  const ctx = liveContext()
  if (ctx) SOUNDS[name](ctx)
}

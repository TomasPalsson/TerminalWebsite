import { liveContext } from '../../../../utils/audio'
import { sceneStore } from '../../sceneStore'
import { KNOCKS, NOTES, ORDER, GIGGLE_AT, WHISPER_AT, relightAt } from './elfRockBehaviour'

/** Everything here is quiet and a long way off: each sound goes through a soft echo and a small, dark room */

type Bus = { ctx: AudioContext; input: GainNode; noise: AudioBuffer }
let bus: Bus | null = null

/** A tail of decaying noise: the convolver's idea of a hollow place under the snow */
function tail(ctx: AudioContext): AudioBuffer {
  const length = Math.floor(ctx.sampleRate * 1.8)
  const buffer = ctx.createBuffer(2, length, ctx.sampleRate)
  for (let c = 0; c < 2; c++) {
    const data = buffer.getChannelData(c)
    for (let i = 0; i < length; i++) data[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / length, 3.2)
  }
  return buffer
}

function build(ctx: AudioContext): Bus {
  const input = ctx.createGain()
  const out = ctx.createGain()
  out.gain.value = 0.9
  out.connect(ctx.destination)
  input.connect(out)
  // Echo: each repeat a little duller and quieter
  const delay = ctx.createDelay(1)
  delay.delayTime.value = 0.29
  const soften = ctx.createBiquadFilter()
  soften.type = 'lowpass'
  soften.frequency.value = 2200
  const feedback = ctx.createGain()
  feedback.gain.value = 0.4
  const wet = ctx.createGain()
  wet.gain.value = 0.55
  input.connect(delay)
  delay.connect(soften)
  soften.connect(feedback)
  feedback.connect(delay)
  soften.connect(wet)
  wet.connect(out)
  const room = ctx.createConvolver()
  room.buffer = tail(ctx)
  const send = ctx.createGain()
  send.gain.value = 0.35
  input.connect(send)
  send.connect(room)
  room.connect(out)
  const noise = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate)
  const data = noise.getChannelData(0)
  for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1
  return { ctx, input, noise }
}

/** The bus for the live context, or null when sound is off or there is no audio */
function open(): Bus | null {
  if (!sceneStore.getState().sound) return null
  const ctx = liveContext()
  if (!ctx) return null
  if (!bus || bus.ctx !== ctx) bus = build(ctx)
  return bus
}

type Ping = { hz: number; at?: number; seconds: number; level: number; type?: OscillatorType; to?: number }

/** One soft note: a quick rise, a long fall */
function ping({ ctx, input }: Bus, { hz, at = 0, seconds, level, type = 'sine', to }: Ping) {
  const t = ctx.currentTime + at
  const osc = ctx.createOscillator()
  const gain = ctx.createGain()
  osc.type = type
  osc.frequency.setValueAtTime(hz, t)
  if (to) osc.frequency.exponentialRampToValueAtTime(to, t + seconds)
  gain.gain.setValueAtTime(0.0001, t)
  gain.gain.exponentialRampToValueAtTime(level, t + 0.008)
  gain.gain.exponentialRampToValueAtTime(0.0001, t + seconds)
  osc.connect(gain)
  gain.connect(input)
  osc.start(t)
  osc.stop(t + seconds + 0.05)
}

type Breath = { at?: number; seconds: number; level: number; hz: number; to?: number; q?: number }

/** Filtered noise that swells and fades: whispers, taps, the rub of a sleeve */
function breath({ ctx, input, noise }: Bus, { at = 0, seconds, level, hz, to, q = 2 }: Breath) {
  const t = ctx.currentTime + at
  const source = ctx.createBufferSource()
  const filter = ctx.createBiquadFilter()
  const gain = ctx.createGain()
  source.buffer = noise
  source.loop = true
  filter.type = 'bandpass'
  filter.Q.value = q
  filter.frequency.setValueAtTime(hz, t)
  if (to) filter.frequency.linearRampToValueAtTime(to, t + seconds)
  gain.gain.setValueAtTime(0.0001, t)
  gain.gain.exponentialRampToValueAtTime(level, t + seconds * 0.35)
  gain.gain.exponentialRampToValueAtTime(0.0001, t + seconds)
  source.connect(filter)
  filter.connect(gain)
  gain.connect(input)
  source.start(t, Math.random() * 0.5)
  source.stop(t + seconds + 0.05)
}

/** Three tiny knocks, then whispering behind the windows, a giggle, and a chime for each light coming back */
export function playKnock() {
  const b = open()
  if (!b) return
  KNOCKS.forEach((at) => {
    ping(b, { hz: 640, to: 330, at, seconds: 0.07, level: 0.16, type: 'triangle' })
    breath(b, { at, seconds: 0.04, level: 0.1, hz: 1300, q: 1.2 })
  })
  const syllables = [0, 0.24, 0.45, 0.78, 1.0]
  syllables.forEach((s, i) => breath(b, { at: WHISPER_AT + s, seconds: 0.2, level: 0.05, hz: 3000 + (i % 3) * 700, to: 4800 - (i % 2) * 900, q: 3 }))
  const gigAt = GIGGLE_AT
  Array.from({ length: 6 }, (_, i) => {
    ping(b, { hz: 760 + (i % 2) * 170, to: 1150 + (i % 2) * 120, at: gigAt + i * 0.095, seconds: 0.09, level: 0.05 * (1 - i * 0.1), type: 'triangle' })
  })
  ORDER.forEach((win) => ping(b, { hz: 1568 + ORDER.indexOf(win) * 110, at: relightAt(win), seconds: 0.5, level: 0.035 }))
}

/** A bell no bigger than a thimble: high, thin, ringing on in the echo */
export function playBell() {
  const b = open()
  if (!b) return
  ;[[2637, 0.1, 2.2], [3951, 0.045, 1.4], [6240, 0.02, 0.8]].forEach(([hz, level, seconds]) => ping(b, { hz, seconds, level }))
}

/** A mushroom's note, round as a glass harmonica with a faint shimmer above */
export function playNote(note: number) {
  const b = open()
  if (!b) return
  const hz = NOTES[note % NOTES.length]
  ping(b, { hz, seconds: 1.6, level: 0.11 })
  ping(b, { hz: hz * 2.01, seconds: 0.9, level: 0.035 })
  ping(b, { hz: hz * 3.99, seconds: 0.35, level: 0.012, type: 'triangle' })
}

/** A coin set down on stone */
export function playCoin() {
  const b = open()
  if (!b) return
  ping(b, { hz: 2093, seconds: 0.7, level: 0.07 })
  ping(b, { hz: 3136, at: 0.06, seconds: 0.5, level: 0.04 })
  breath(b, { seconds: 0.03, level: 0.06, hz: 4200, q: 1 })
}

/** The gift changing behind your back: a handful of notes tumbling up, quietly */
export function playChange() {
  const b = open()
  if (!b) return
  ;[1319, 1568, 1976, 2637].forEach((hz, i) => ping(b, { hz, at: i * 0.07, seconds: 0.6, level: 0.04 }))
}

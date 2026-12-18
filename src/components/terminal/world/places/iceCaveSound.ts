import { liveContext } from '../../../../utils/audio'
import { playRecording } from '../../../../utils/recordings'
import { sceneStore } from '../../sceneStore'
import { CRYSTALS } from './iceCaveLayout'

/** The cave's sounds: a glass harmonica made from nothing through a long reverb, and drops (recorded, when they have arrived) with an echo */

/** Ratio to the note, loudness, seconds it takes to die away: bowls of glass ring nearly pure, with faint inharmonic overtones */
export const PARTIALS: [number, number, number][] = [
  [1, 1, 6],
  [2.0, 0.28, 3.4],
  [2.76, 0.12, 2.4],
  [5.4, 0.045, 1.4],
]

type Bus = { ctx: AudioContext; input: GainNode }
let bus: Bus | null = null

/** Noise that dies away: a stone hall, a bit dark at the end */
function impulse(ctx: AudioContext, seconds: number): AudioBuffer {
  const buffer = ctx.createBuffer(2, Math.floor(ctx.sampleRate * seconds), ctx.sampleRate)
  for (let ch = 0; ch < 2; ch++) {
    const data = buffer.getChannelData(ch)
    let last = 0
    for (let i = 0; i < data.length; i++) {
      const t = i / data.length
      last += (Math.random() * 2 - 1 - last) * (0.55 - 0.45 * t)
      data[i] = last * (1 - t) ** 2.2 * 1.6
    }
  }
  return buffer
}

/** Dry and reverberant paths into the speakers, built once per audio context */
function output(): Bus | null {
  const ctx = liveContext()
  if (!ctx) return null
  if (bus?.ctx === ctx) return bus
  const input = ctx.createGain()
  const wet = ctx.createGain()
  const verb = ctx.createConvolver()
  verb.buffer = impulse(ctx, 4.2)
  wet.gain.value = 0.7
  input.gain.value = 0.9
  input.connect(ctx.destination)
  input.connect(verb)
  verb.connect(wet)
  wet.connect(ctx.destination)
  bus = { ctx, input }
  return bus
}

const audible = () => sceneStore.getState().sound

/** One struck glass: a few sine partials, the first doubled and a hair out of tune so it shimmers */
function glass(b: Bus, freq: number, level: number, at: number, length: number) {
  const t = b.ctx.currentTime + at
  PARTIALS.forEach(([ratio, loud, decay], p) => {
    const voices = p === 0 ? [-1.8, 1.8] : [0]
    voices.forEach((cents) => {
      const osc = b.ctx.createOscillator()
      const gain = b.ctx.createGain()
      osc.type = 'sine'
      osc.frequency.value = freq * ratio * 2 ** (cents / 1200)
      const peak = (level * loud * 0.2) / voices.length
      gain.gain.setValueAtTime(0.0001, t)
      gain.gain.exponentialRampToValueAtTime(peak, t + 0.014)
      gain.gain.exponentialRampToValueAtTime(0.0001, t + decay * length)
      osc.connect(gain)
      gain.connect(b.input)
      osc.start(t)
      osc.stop(t + decay * length + 0.05)
    })
  })
}

/** Crystal `i` rings its long glassy note */
export function ringNote(i: number) {
  if (!audible()) return
  const b = output()
  if (b) glass(b, CRYSTALS[i].freq, 1, 0, 1)
}

/** All seven at once, an octave of the lowest above them, and a longer tail */
export function ringChord() {
  if (!audible()) return
  const b = output()
  if (!b) return
  CRYSTALS.forEach((c, i) => glass(b, c.freq, 0.7, i * 0.025, 1.7))
  glass(b, CRYSTALS[0].freq * 4, 0.45, 0.2, 1.9)
}

/** How loud the recorded drop and the recorded ice are sent into the hall, to sit where the made plink did */
const [DROP_GAIN, CREAK_GAIN] = [0.35, 0.1]
/** One drop in this many is answered by the ice itself, settling somewhere in the dark */
const CREAK_ODDS = 0.07

/** The made drop: a little plink falling in pitch */
function plink(ctx: AudioContext, into: AudioNode) {
  const t = ctx.currentTime
  const osc = ctx.createOscillator()
  const gain = ctx.createGain()
  const pitch = 1100 + Math.random() * 700
  osc.frequency.setValueAtTime(pitch, t)
  osc.frequency.exponentialRampToValueAtTime(pitch * 0.55, t + 0.09)
  gain.gain.setValueAtTime(0.0001, t)
  gain.gain.exponentialRampToValueAtTime(0.16, t + 0.004)
  gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.16)
  osc.connect(gain)
  gain.connect(into)
  osc.start(t)
  osc.stop(t + 0.2)
}

/** A drop landing in the pool far from the walker: a real drop when it has been fetched, a little plink until then, and its echoes off the walls */
export function dropSound() {
  if (!audible()) return
  const b = output()
  if (!b) return
  const { ctx } = b
  const t = ctx.currentTime
  const voice = ctx.createGain()
  if (!playRecording('drip', { gain: DROP_GAIN, spread: 0.15, out: voice })) plink(ctx, voice)
  else if (Math.random() < CREAK_ODDS) playRecording('iceCrack', { gain: CREAK_GAIN, rate: 0.7, spread: 0.2, delay: 0.5 + Math.random(), out: b.input })
  const echo = ctx.createDelay(1)
  const back = ctx.createGain()
  const dark = ctx.createBiquadFilter()
  echo.delayTime.value = 0.31
  back.gain.value = 0.42
  dark.type = 'lowpass'
  dark.frequency.value = 2200
  voice.connect(b.input)
  voice.connect(echo)
  echo.connect(dark)
  dark.connect(back)
  back.connect(echo)
  dark.connect(b.input)
  // The echo loop would run for ever: let go of it once it has faded
  back.gain.setValueAtTime(0.42, t + 1.6)
  back.gain.linearRampToValueAtTime(0, t + 2.2)
}

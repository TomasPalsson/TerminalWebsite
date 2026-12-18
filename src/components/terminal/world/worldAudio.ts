import { versioned } from '../../../utils/assetVersions'
import { liveContext } from '../../../utils/audio'
import { AT_ONCE } from './earshot'
import { loadRecording, preloadRecordings, startBed, type Bed, type RecordingKey } from '../../../utils/recordings'

/** Sounds outdoors that never stop, only swell and fade: each layer's level is set many times a second. Made from noise at first; wind and sea are real recordings once those have been fetched */
type Noise = 'wind' | 'gusts' | 'sea' | 'runners'
type Layer = Noise | 'music'

const MUSIC = versioned('/audio/uti.mp3')
const MUSIC_LEVEL = 0.8

type Running = { layers: Record<Layer, GainNode>; out: GainNode; stop: () => void }
let running: Running | null = null

/** Ten seconds of noise that joins up with itself */
function noiseLoop(ctx: AudioContext): AudioBuffer {
  const [rate, seconds, overlap] = [ctx.sampleRate, 10, 1]
  const buffer = ctx.createBuffer(2, rate * seconds, rate)
  for (let side = 0; side < 2; side++) {
    const data = buffer.getChannelData(side)
    const extra = new Float32Array(rate * overlap)
    let brown = 0
    const next = () => {
      brown += (Math.random() * 2 - 1 - brown) * 0.12
      return brown
    }
    for (let i = 0; i < extra.length; i++) extra[i] = next()
    for (let i = 0; i < data.length; i++) data[i] = next()
    // The end fades into what comes before the beginning
    for (let i = 0; i < extra.length; i++) {
      const k = i / extra.length
      const at = data.length - extra.length + i
      data[at] = data[at] * Math.sqrt(1 - k) + extra[i] * Math.sqrt(k)
    }
  }
  return buffer
}

const FILTERS: Record<Noise, [BiquadFilterType, number, number]> = {
  wind: ['lowpass', 320, 0.4],
  gusts: ['bandpass', 620, 1.8],
  sea: ['lowpass', 900, 0.3],
  runners: ['highpass', 1400, 0.5],
}

/** The recording that takes a layer over once it has been fetched, and how loud it plays to sit where the noise did */
const RECORDED: Partial<Record<Noise, [RecordingKey, number]>> = { wind: ['wind', 0.7], gusts: ['gust', 0.58], sea: ['sea', 0.8] }

/** Swaps a layer's noise for its recording when that arrives: one fades up as the other fades away. The layer's own level goes on being set as before */
function record(name: Noise, layer: GainNode, noise: GainNode, beds: Bed[], live: () => boolean) {
  const recorded = RECORDED[name]
  if (!recorded) return
  const [key, level] = recorded
  void loadRecording(key).then(() => {
    const bed = live() ? startBed(key, layer) : null
    if (!bed) return
    const now = layer.context.currentTime
    bed.level.gain.setTargetAtTime(level, now, 0.8)
    noise.gain.setTargetAtTime(0, now, 0.8)
    beds.push(bed)
  })
}

function playMusic(ctx: AudioContext, out: AudioNode): { gain: GainNode; hush: () => void } {
  const element = new Audio(MUSIC)
  element.loop = true
  const source = ctx.createMediaElementSource(element)
  const gain = ctx.createGain()
  gain.gain.setValueAtTime(0.0001, ctx.currentTime)
  gain.gain.linearRampToValueAtTime(MUSIC_LEVEL, ctx.currentTime + 6)
  source.connect(gain)
  gain.connect(out)
  element.play().catch(() => {})
  const hush = () => {
    element.pause()
    source.disconnect()
    element.removeAttribute('src')
    element.load()
  }
  return { gain, hush }
}

/** Starts everything, silent but for the music; returns how to stop it */
export function startWorldAudio(): () => void {
  const ctx = liveContext()
  if (!ctx || running) return () => {}
  const out = ctx.createGain()
  out.connect(ctx.destination)
  const buffer = noiseLoop(ctx)
  const sources: AudioBufferSourceNode[] = []
  const beds: Bed[] = []
  const layers = Object.fromEntries(
    (Object.keys(FILTERS) as Noise[]).map((name, i) => {
      const source = ctx.createBufferSource()
      const tone = ctx.createBiquadFilter()
      const gain = ctx.createGain()
      const noise = ctx.createGain()
      const [type, frequency, q] = FILTERS[name]
      source.buffer = buffer
      source.loop = true
      tone.type = type
      tone.frequency.value = frequency
      tone.Q.value = q
      gain.gain.value = 0
      source.connect(tone)
      tone.connect(noise)
      noise.connect(gain)
      gain.connect(out)
      source.start(0, i * 2.3)
      sources.push(source)
      record(name, gain, noise, beds, () => running?.out === out)
      return [name, gain]
    })
  ) as Record<Noise, GainNode>
  const { gain: music, hush } = playMusic(ctx, out)
  const stop = () => {
    running = null
    out.gain.setTargetAtTime(0, ctx.currentTime, 0.15)
    setTimeout(() => {
      hush()
      sources.forEach((s) => s.stop())
      beds.forEach((b) => b.stop())
      out.disconnect()
    }, 700)
  }
  running = { layers: { ...layers, music }, out, stop }
  // What plays from the first moment; the rest is fetched as the walker nears where it is heard (earshot.ts)
  void preloadRecordings(AT_ONCE)
  return stop
}

/** The music outdoors, or nothing while the orchestra has the sky */
export const setScore = (on: boolean) => setLayer('music', on ? MUSIC_LEVEL : 0)

/** Eases a layer towards a level */
export function setLayer(name: Layer, level: number) {
  if (!running) return
  const { gain } = running.layers[name]
  const { currentTime } = running.out.context
  gain.cancelScheduledValues(currentTime)
  gain.setTargetAtTime(level, currentTime, name === 'music' ? 0.8 : 0.2)
}

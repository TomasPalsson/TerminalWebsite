import { liveContext } from '../../../utils/audio'

/** Sounds outdoors that never stop, only swell and fade: each layer's level is set many times a second */
type Noise = 'wind' | 'gusts' | 'sea' | 'runners'
type Layer = Noise | 'music'

const MUSIC = '/audio/uti.mp3'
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
  const layers = Object.fromEntries(
    (Object.keys(FILTERS) as Noise[]).map((name, i) => {
      const source = ctx.createBufferSource()
      const tone = ctx.createBiquadFilter()
      const gain = ctx.createGain()
      const [type, frequency, q] = FILTERS[name]
      source.buffer = buffer
      source.loop = true
      tone.type = type
      tone.frequency.value = frequency
      tone.Q.value = q
      gain.gain.value = 0
      source.connect(tone)
      tone.connect(gain)
      gain.connect(out)
      source.start(0, i * 2.3)
      sources.push(source)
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
      out.disconnect()
    }, 700)
  }
  running = { layers: { ...layers, music }, out, stop }
  return stop
}

/** The music outdoors, or nothing while the orchestra has the sky */
export const setScore = (on: boolean) => setLayer('music', on ? MUSIC_LEVEL : 0)

/** Quiets the whole outdoors, for the trip to the moon */
export function hushWorld(hushed: boolean) {
  if (!running) return
  running.out.gain.setTargetAtTime(hushed ? 0 : 1, running.out.context.currentTime, 0.6)
}

/** Eases a layer towards a level */
export function setLayer(name: Layer, level: number) {
  if (!running) return
  const { gain } = running.layers[name]
  const { currentTime } = running.out.context
  gain.cancelScheduledValues(currentTime)
  gain.setTargetAtTime(level, currentTime, name === 'music' ? 0.8 : 0.2)
}

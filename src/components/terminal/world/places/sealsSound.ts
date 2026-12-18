import { liveContext } from '../../../../utils/audio'
import { playRecording } from '../../../../utils/recordings'
import { sceneStore } from '../../sceneStore'

/** How loud a seal is from here: plain at the water's edge, gone by the cabin */
export const hearing = (distance: number) => {
  const t = Math.min(1, Math.max(0, (60 - distance) / 50))
  return t * t
}

type Voice = { from: number; to: number; length: number; peak: number; rasp: number; mouth: number }

/** The sounds a hauled-out seal makes: all one throat, opened and pitched differently */
const VOICES: Record<'grunt' | 'bark' | 'yawn', Voice> = {
  grunt: { from: 96, to: 70, length: 0.42, peak: 0.1, rasp: 31, mouth: 420 },
  bark: { from: 230, to: 150, length: 0.2, peak: 0.13, rasp: 44, mouth: 900 },
  yawn: { from: 150, to: 104, length: 1.1, peak: 0.06, rasp: 17, mouth: 600 },
}

function ready(distance: number): { ctx: AudioContext; level: number } | null {
  if (!sceneStore.getState().sound) return null
  const level = hearing(distance)
  const ctx = liveContext()
  if (!ctx || ctx.state !== 'running' || level < 0.02) return null
  return { ctx, level }
}

/** A buzzing throat through a mouth: a sawtooth, broken up by a slower beat, rounded off by a filter */
function throat(ctx: AudioContext, v: Voice, at: number, level: number) {
  const voice = ctx.createOscillator()
  voice.type = 'sawtooth'
  voice.frequency.setValueAtTime(v.from, at)
  voice.frequency.exponentialRampToValueAtTime(v.to, at + v.length)
  const rasp = ctx.createOscillator()
  rasp.frequency.value = v.rasp
  const depth = ctx.createGain()
  depth.gain.value = 0.5
  const broken = ctx.createGain()
  broken.gain.value = 0.5
  rasp.connect(depth)
  depth.connect(broken.gain)
  const mouth = ctx.createBiquadFilter()
  mouth.type = 'lowpass'
  mouth.frequency.value = v.mouth
  mouth.Q.value = 2.5
  const swell = ctx.createGain()
  swell.gain.setValueAtTime(0.0001, at)
  swell.gain.exponentialRampToValueAtTime(v.peak * level, at + v.length * 0.25)
  swell.gain.exponentialRampToValueAtTime(0.0001, at + v.length)
  voice.connect(broken)
  broken.connect(mouth)
  mouth.connect(swell)
  swell.connect(ctx.destination)
  for (const osc of [voice, rasp]) {
    osc.start(at)
    osc.stop(at + v.length + 0.05)
  }
}

/** A grunt in its sleep, a yawn, or the bark that sends them all into the water: twice, sharply */
export function playSeal(kind: keyof typeof VOICES, distance: number, pitch = 1) {
  const r = ready(distance)
  if (!r) return
  // The grunt is a real harbour seal when its recording is here
  if (kind === 'grunt' && playRecording('sealRoar', { gain: 0.2 * r.level, rate: pitch })) return
  const v = { ...VOICES[kind], from: VOICES[kind].from * pitch, to: VOICES[kind].to * pitch }
  throat(r.ctx, v, r.ctx.currentTime, r.level)
  if (kind === 'bark') throat(r.ctx, v, r.ctx.currentTime + 0.27, r.level * 0.8)
}

let hiss: AudioBuffer | null = null

/** Water: a body going in (`size` 1) or a nose blowing as it comes up (`size` 0.3) */
export function playWater(distance: number, size: number) {
  const r = ready(distance)
  if (!r) return
  const { ctx } = r
  if (!hiss || hiss.sampleRate !== ctx.sampleRate) {
    hiss = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate)
    const data = hiss.getChannelData(0)
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1
  }
  const length = 0.18 + 0.5 * size
  const source = ctx.createBufferSource()
  source.buffer = hiss
  const band = ctx.createBiquadFilter()
  band.type = 'bandpass'
  band.frequency.setValueAtTime(size > 0.5 ? 1300 : 2200, ctx.currentTime)
  band.frequency.exponentialRampToValueAtTime(size > 0.5 ? 380 : 1400, ctx.currentTime + length)
  band.Q.value = 0.8
  const gain = ctx.createGain()
  gain.gain.setValueAtTime(0.0001, ctx.currentTime)
  gain.gain.exponentialRampToValueAtTime(0.16 * size * r.level + 0.0002, ctx.currentTime + 0.03)
  gain.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + length)
  source.connect(band)
  band.connect(gain)
  gain.connect(ctx.destination)
  source.start()
  source.stop(ctx.currentTime + length + 0.05)
}

import { liveContext } from '../../../../utils/audio'
import { feedBed } from '../../../../utils/recordings'

let noise: AudioBuffer | null = null

function noiseOf(ctx: AudioContext): AudioBuffer {
  if (noise?.sampleRate === ctx.sampleRate) return noise
  noise = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate)
  const data = noise.getChannelData(0)
  for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1
  return noise
}

/** How loud the recorded fire is at the fireside */
const FIRE_GAIN = 0.45
/** The longest hush between two calls is six seconds: the recorded fire burns on through it, and dies down after */
const HOLD = 7

/**
 * The fire, heard at `level` from the left or right as `pan` says. Called every time it snaps while somebody is near:
 * a real fire burns for as long as the calls keep coming once it has been fetched; until then each call is one snap,
 * a few dry pops of filtered noise.
 */
export function crackle(level: number, pan: number): void {
  if (level < 0.002) return
  const ctx = liveContext()
  if (!ctx || feedBed('fire', level * FIRE_GAIN, pan, HOLD)) return
  const out = ctx.createStereoPanner()
  out.pan.value = pan
  out.connect(ctx.destination)
  const pops = 1 + Math.floor(Math.random() * 3)
  for (let i = 0; i < pops; i++) {
    const t = ctx.currentTime + i * (0.02 + Math.random() * 0.06)
    const seconds = 0.012 + Math.random() * 0.035
    const source = ctx.createBufferSource()
    const filter = ctx.createBiquadFilter()
    const gain = ctx.createGain()
    source.buffer = noiseOf(ctx)
    filter.type = 'bandpass'
    filter.frequency.value = 1400 + Math.random() * 3800
    filter.Q.value = 1.2 + Math.random() * 3
    gain.gain.setValueAtTime(0.0001, t)
    gain.gain.exponentialRampToValueAtTime(level * (0.4 + Math.random() * 0.6) * 0.5, t + 0.003)
    gain.gain.exponentialRampToValueAtTime(0.0001, t + seconds)
    source.connect(filter)
    filter.connect(gain)
    gain.connect(out)
    source.start(t, Math.random() * 0.5)
    source.stop(t + seconds + 0.02)
  }
}

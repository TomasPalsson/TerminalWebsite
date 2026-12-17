import { liveContext } from '../../../../utils/audio'

const NOTES = [
  { from: 117, to: 113, at: 0, seconds: 1.9 },
  { from: 87.3, to: 82, at: 2.15, seconds: 3.0 },
]

let air: AudioBuffer | null = null
function breath(ctx: AudioContext): AudioBuffer {
  if (air?.sampleRate === ctx.sampleRate) return air
  air = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate)
  const data = air.getChannelData(0)
  for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1
  return air
}

/** One long blast: two saws a hair apart, a sub an octave down and a rush of air, through a mouth that opens */
function blast(ctx: AudioContext, bus: AudioNode, { from, to, at, seconds }: (typeof NOTES)[number]) {
  const t = ctx.currentTime + 0.03 + at
  const mouth = ctx.createBiquadFilter()
  mouth.type = 'lowpass'
  mouth.Q.value = 3
  mouth.frequency.setValueAtTime(180, t)
  mouth.frequency.linearRampToValueAtTime(760, t + 0.5)
  mouth.frequency.linearRampToValueAtTime(420, t + seconds)
  const gain = ctx.createGain()
  gain.gain.setValueAtTime(0.0001, t)
  gain.gain.exponentialRampToValueAtTime(0.9, t + 0.32)
  gain.gain.setValueAtTime(0.9, t + seconds - 0.35)
  gain.gain.exponentialRampToValueAtTime(0.0001, t + seconds + 0.4)
  mouth.connect(gain)
  gain.connect(bus)
  const voices: [OscillatorType, number, number][] = [['sawtooth', 1, 6], ['sawtooth', 1, -7], ['sine', 0.5, 0], ['square', 0.5, 3]]
  voices.forEach(([type, mult, cents], i) => {
    const osc = ctx.createOscillator()
    const level = ctx.createGain()
    osc.type = type
    osc.detune.value = cents
    osc.frequency.setValueAtTime(from * mult * 1.06, t)
    osc.frequency.exponentialRampToValueAtTime(from * mult, t + 0.25)
    osc.frequency.linearRampToValueAtTime(to * mult, t + seconds)
    level.gain.value = i < 2 ? 0.2 : i === 2 ? 0.5 : 0.08
    osc.connect(level)
    level.connect(mouth)
    osc.start(t)
    osc.stop(t + seconds + 0.5)
  })
  const rush = ctx.createBufferSource()
  const rushFilter = ctx.createBiquadFilter()
  const rushGain = ctx.createGain()
  rush.buffer = breath(ctx)
  rush.loop = true
  rushFilter.type = 'bandpass'
  rushFilter.frequency.value = 340
  rushGain.gain.setValueAtTime(0.0001, t)
  rushGain.gain.exponentialRampToValueAtTime(0.12, t + 0.2)
  rushGain.gain.exponentialRampToValueAtTime(0.0001, t + seconds)
  rush.connect(rushFilter)
  rushFilter.connect(rushGain)
  rushGain.connect(bus)
  rush.start(t)
  rush.stop(t + seconds + 0.1)
}

/** The foghorn: a huge low two-note call, with its echo coming back off the fjord */
export function playHorn(): void {
  const ctx = liveContext()
  if (!ctx) return
  const dry = ctx.createGain()
  dry.gain.value = 1.15
  dry.connect(ctx.destination)
  const echo = ctx.createDelay(2)
  const damp = ctx.createBiquadFilter()
  const back = ctx.createGain()
  echo.delayTime.value = 0.74
  damp.type = 'lowpass'
  damp.frequency.value = 520
  back.gain.value = 0.46
  dry.connect(echo)
  echo.connect(damp)
  const wet = ctx.createGain()
  wet.gain.value = 0.35
  damp.connect(back)
  back.connect(echo)
  damp.connect(wet)
  wet.connect(ctx.destination)
  NOTES.forEach((note) => blast(ctx, dry, note))
  // The echo dies away on its own; the nodes are let go once it has
  setTimeout(() => [dry, echo, damp, back, wet].forEach((n) => n.disconnect()), 14000)
}

import { liveContext } from './audio'
import { versioned } from './assetVersions'

/** Sounds that go on for a while: the record, the fire with the wind outside, and the cat */

/** A sound that is running, and how to let it die away */
type Running = { stop: () => void }

const FADE = 1.2

/** Output that fades in on creation and out on `close` */
function fadingBus(ctx: AudioContext, level: number, cutoff: number) {
  const gain = ctx.createGain()
  const tone = ctx.createBiquadFilter()
  tone.type = 'lowpass'
  tone.frequency.value = cutoff
  gain.gain.setValueAtTime(0.0001, ctx.currentTime)
  gain.gain.linearRampToValueAtTime(level, ctx.currentTime + FADE)
  tone.connect(gain)
  gain.connect(ctx.destination)
  const close = () => {
    gain.gain.cancelScheduledValues(ctx.currentTime)
    gain.gain.setTargetAtTime(0.0001, ctx.currentTime, FADE / 4)
    setTimeout(() => gain.disconnect(), FADE * 2000)
  }
  return { input: tone, close }
}

/** A looping buffer filled one sample at a time */
function loop(ctx: AudioContext, seconds: number, sample: (i: number) => number): AudioBufferSourceNode {
  const buffer = ctx.createBuffer(1, Math.floor(ctx.sampleRate * seconds), ctx.sampleRate)
  const data = buffer.getChannelData(0)
  for (let i = 0; i < data.length; i++) data[i] = sample(i)
  const source = ctx.createBufferSource()
  source.buffer = buffer
  source.loop = true
  return source
}

/** Rare sharp ticks that ring down over a few dozen samples: dust on vinyl, sap in a log */
function ticks(chance: number, decay: number) {
  let ring = 0
  return () => {
    if (Math.random() < chance) ring = 0.3 + Math.random() * 0.7
    ring *= decay
    return ring * (Math.random() * 2 - 1)
  }
}

/** "Norðurljós", for orchestra: written and rendered by scripts/score */
const RECORD = versioned('/audio/nordurljos.mp3')

let player: { element: HTMLAudioElement; source: MediaElementAudioSourceNode; meter: AnalyserNode } | null = null

/** The element is made once: a context can only ever adopt it once. It streams, so nothing loads before the first play. */
function recordPlayer(ctx: AudioContext) {
  if (player) return player
  const element = new Audio(RECORD)
  element.loop = true
  const source = ctx.createMediaElementSource(element)
  const meter = ctx.createAnalyser()
  meter.fftSize = 1024
  source.connect(meter)
  player = { element, source, meter }
  return player
}

const samples = new Float32Array(1024)

/** How loud the record is at this moment, 0..1, for needles and lights to follow */
export function musicLevel(): number {
  if (!player || player.element.paused) return 0
  player.meter.getFloatTimeDomainData(samples)
  const power = samples.reduce((sum, v) => sum + v * v, 0) / samples.length
  return Math.min(1, Math.sqrt(power) * 3.2)
}

/** Counts the starts, so a fade that ends late knows it has been overtaken */
let playing = 0
/** Seconds since the needle was dropped, or null when the record is not heard */
export const musicTime = (): number | null => (player && !player.element.paused && player.element.currentTime >= cue ? player.element.currentTime - cue : null)

/** Seconds into the record the next start begins at */
let cue = 0

function playRecord(ctx: AudioContext): Running {
  const { element, source } = recordPlayer(ctx)
  const bus = fadingBus(ctx, 1, 16000)
  source.connect(bus.input)
  element.currentTime = cue
  // Refused without a click first; the button that asks is one
  element.play().catch(() => {})
  const token = (playing += 1)
  return {
    stop: () => {
      bus.close()
      setTimeout(() => {
        source.disconnect(bus.input)
        // Unless it has been started again during the fade
        if (token === playing) element.pause()
      }, FADE * 1000)
    },
  }
}
/** Wind against the glass, swelling and falling, with the stove crackling in front of it */
function playHearth(ctx: AudioContext): Running {
  const bus = fadingBus(ctx, 0.16, 5200)
  let low = 0
  const seconds = 8
  const wind = loop(ctx, seconds, (i) => {
    low += (Math.random() * 2 - 1 - low) * 0.018
    // Whole cycles per loop, so the swell meets itself at the seam
    const swell = 0.55 + 0.45 * Math.sin((i / ctx.sampleRate / seconds) * Math.PI * 2 * 2)
    return low * 5 * swell
  })
  const fire = loop(ctx, 5, ticks(0.00012, 0.985))
  ;[wind, fire].forEach((source) => {
    source.connect(bus.input)
    source.start()
  })
  return {
    stop: () => {
      bus.close()
      ;[wind, fire].forEach((source) => source.stop(ctx.currentTime + FADE))
    },
  }
}

/** Starts and stops one lasting sound, never more than one of it at a time */
function lasting(play: (ctx: AudioContext) => Running) {
  let running: Running | null = null
  return (on: boolean) => {
    if (on === (running !== null)) return
    if (!on) {
      running?.stop()
      running = null
      return
    }
    const ctx = liveContext()
    if (ctx) running = play(ctx)
  }
}

const turnRecord = lasting(playRecord)
/** Turns the record on or off; `from` is where in it to drop the needle, in seconds */
export function setMusic(on: boolean, from = 0): void {
  cue = from
  turnRecord(on)
}
/** Turns the fire and the wind on or off */
export const setHearth = lasting(playHearth)

/** A few breaths of purring: a low rumble chopped 25 times a second, in and out */
export function playPurr(): void {
  const ctx = liveContext()
  if (!ctx) return
  const seconds = 6
  let low = 0
  const source = loop(ctx, seconds, (i) => {
    const t = i / ctx.sampleRate
    low += (Math.random() * 2 - 1 - low) * 0.06
    const flutter = Math.pow(0.5 + 0.5 * Math.sin(t * Math.PI * 2 * 25), 3)
    const breath = 0.35 + 0.65 * Math.abs(Math.sin((t * Math.PI) / 1.5))
    const edges = Math.min(1, t * 2, (seconds - t) * 1.2)
    return low * flutter * breath * edges * 2.2
  })
  source.loop = false
  const gain = ctx.createGain()
  gain.gain.value = 0.28
  source.connect(gain)
  gain.connect(ctx.destination)
  source.start()
}

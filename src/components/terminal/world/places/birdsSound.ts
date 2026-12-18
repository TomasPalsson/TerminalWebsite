import { liveContext } from '../../../../utils/audio'
import { playRecording } from '../../../../utils/recordings'
import { sceneStore } from '../../sceneStore'

/** How much of a call reaches somebody `distance` metres off, when it carries `reach` metres at all */
export const carried = (distance: number, reach: number) => {
  const t = Math.min(1, Math.max(0, 1 - distance / reach))
  return t * t
}

type Note = { type: OscillatorType; from: number; to: number; at: number; length: number; peak: number; rasp?: number; through: number }

/** One note of a bird's voice: a gliding tone through a band of the throat, made hoarse by a fast flutter if asked */
function note(ctx: AudioContext, n: Note) {
  const voice = ctx.createOscillator()
  const throat = ctx.createBiquadFilter()
  const level = ctx.createGain()
  voice.type = n.type
  voice.frequency.setValueAtTime(n.from, n.at)
  voice.frequency.exponentialRampToValueAtTime(n.to, n.at + n.length)
  throat.type = 'bandpass'
  throat.frequency.value = n.through
  throat.Q.value = 1.1
  level.gain.setValueAtTime(0.0001, n.at)
  level.gain.exponentialRampToValueAtTime(n.peak, n.at + n.length * 0.2)
  level.gain.exponentialRampToValueAtTime(0.0001, n.at + n.length)
  voice.connect(throat)
  throat.connect(level)
  const voices = [voice]
  if (n.rasp) {
    const flutter = ctx.createOscillator()
    const depth = ctx.createGain()
    const body = ctx.createGain()
    flutter.type = 'square'
    flutter.frequency.value = n.rasp
    depth.gain.value = 0.5
    body.gain.value = 0.5
    flutter.connect(depth)
    depth.connect(body.gain)
    level.connect(body)
    body.connect(ctx.destination)
    voices.push(flutter)
  } else level.connect(ctx.destination)
  for (const o of voices) {
    o.start(n.at)
    o.stop(n.at + n.length + 0.05)
  }
}

/** Sound only if the visitor has it on, the browser allows it, and the bird is near enough to hear */
function ready(loud: number): AudioContext | null {
  if (loud < 0.02 || !sceneStore.getState().sound) return null
  return liveContext()
}

/** A raven: two or three low hoarse croaks, the second a little lower. `pitch` near 1 tells one bird from the other. */
export function croak(distance: number, pitch = 1, calls = 2) {
  const loud = carried(distance, 70)
  const ctx = ready(loud)
  if (!ctx) return
  for (let i = 0; i < calls; i++) {
    // A real raven if its recording is here; the made one until then
    if (playRecording('ravenCroak', { gain: 0.15 * loud, rate: pitch, delay: i * 0.45 })) continue
    const at = ctx.currentTime + i * 0.42
    const low = 215 * pitch * (1 - i * 0.06)
    note(ctx, { type: 'sawtooth', from: low * 1.15, to: low * 0.8, at, length: 0.3, peak: 0.11 * loud, rasp: 46, through: 1150 })
    note(ctx, { type: 'square', from: low * 0.5, to: low * 0.4, at, length: 0.28, peak: 0.03 * loud, rasp: 46, through: 600 })
  }
}

/** A gull far off over the water: a long mew, then shorter ones falling away faster and faster */
export function gullCry(distance: number, pitch = 1) {
  const loud = carried(distance, 160)
  const ctx = ready(loud)
  if (!ctx) return
  if (playRecording('gullCry', { gain: 0.12 * loud, rate: pitch })) return
  let at = ctx.currentTime
  for (let i = 0; i < 6; i++) {
    const length = i === 0 ? 0.6 : 0.3 - i * 0.025
    const high = 1250 * pitch * (i === 0 ? 0.92 : 1)
    note(ctx, { type: 'triangle', from: high * 0.8, to: high * (i === 0 ? 1.05 : 0.7), at, length, peak: 0.05 * loud, through: 1900 })
    note(ctx, { type: 'sawtooth', from: high * 1.6, to: high * (i === 0 ? 2.1 : 1.4), at, length, peak: 0.012 * loud, through: 2600 })
    at += length + 0.06
  }
}

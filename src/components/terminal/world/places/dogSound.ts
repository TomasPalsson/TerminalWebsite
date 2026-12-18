import { liveContext } from '../../../../utils/audio'
import { playRecording } from '../../../../utils/recordings'
import { sceneStore } from '../../sceneStore'
import type { DogEvent } from './dogMind'

/** One woof: a rough falling tone with a breath of noise on its front */
function woof(ctx: AudioContext, at: number, pitch: number, level: number) {
  const voice = ctx.createOscillator()
  const body = ctx.createGain()
  const mouth = ctx.createBiquadFilter()
  voice.type = 'sawtooth'
  voice.frequency.setValueAtTime(pitch * 1.5, at)
  voice.frequency.exponentialRampToValueAtTime(pitch * 0.72, at + 0.13)
  mouth.type = 'bandpass'
  mouth.frequency.setValueAtTime(pitch * 3.4, at)
  mouth.frequency.exponentialRampToValueAtTime(pitch * 2.2, at + 0.13)
  mouth.Q.value = 1.6
  body.gain.setValueAtTime(0.0001, at)
  body.gain.exponentialRampToValueAtTime(level, at + 0.015)
  body.gain.exponentialRampToValueAtTime(0.0001, at + 0.17)
  voice.connect(mouth)
  mouth.connect(body)
  body.connect(ctx.destination)
  voice.start(at)
  voice.stop(at + 0.2)
}

/** How loud a recorded woof is played, to sit where the made one did; the second of two is a little softer, the small one softer still */
const [BARK_GAIN, SECOND, YIP_GAIN] = [0.085, 0.85, 0.055]
/** Played this much faster, a woof is the small high one */
const YIP_RATE = 1.5

/** A real dog's woof if it has been fetched: `delay` seconds from now. False when it has not */
const recorded = (gain: number, rate: number, delay = 0) => playRecording('dogBark', { gain, rate, delay, spread: 0.05 })

/**
 * What the dog has to say: two woofs for a greeting, one small high one when it is asked for a trick. `near` is 0..1.
 * A recorded sled dog once it has been fetched; until then each woof is made.
 */
export function dogSays(event: DogEvent, near: number) {
  const ctx = sceneStore.getState().sound ? liveContext() : null
  if (!ctx || near <= 0) return
  const t = ctx.currentTime
  if (event === 'bark') {
    if (recorded(BARK_GAIN * near, 1)) return void recorded(BARK_GAIN * SECOND * near, 0.95, 0.26)
    woof(ctx, t, 300, 0.2 * near)
    woof(ctx, t + 0.26, 280, 0.17 * near)
  } else if (!recorded(YIP_GAIN * near, YIP_RATE)) {
    woof(ctx, t, 520, 0.11 * near)
  }
}

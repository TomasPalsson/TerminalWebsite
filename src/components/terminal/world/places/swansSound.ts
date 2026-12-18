import { liveContext } from '../../../../utils/audio'
import { sceneStore } from '../../sceneStore'
import { heard } from './ptarmigansSound'

/** How far off a whooper is still heard, metres: it is the loudest voice on the lake */
export const REACH = 70

/** One whoop as [pitch at the start, at its top, at the end] in Hz: a bugle note that breaks upwards and falls off */
export const NOTE: [number, number, number] = [520, 760, 690]
/** How long it sounds, seconds */
export const LENGTH = 0.36

/**
 * One whoop of a whooper swan's call: a brassy note through a long windpipe. A sawtooth for the brass, its octave
 * for the honk, both through a mouth that opens as the note breaks. `pitch` tells one bird from another.
 */
export function whoop(distance: number, pitch = 1) {
  const loud = heard(distance, REACH)
  if (loud < 0.02 || !sceneStore.getState().sound) return
  const ctx = liveContext()
  if (!ctx || ctx.state !== 'running') return
  const at = ctx.currentTime + 0.02
  const mouth = ctx.createBiquadFilter()
  mouth.type = 'bandpass'
  mouth.Q.value = 2.2
  mouth.frequency.setValueAtTime(900 * pitch, at)
  mouth.frequency.linearRampToValueAtTime(1500 * pitch, at + LENGTH * 0.3)
  const swell = ctx.createGain()
  swell.gain.setValueAtTime(0.0001, at)
  swell.gain.exponentialRampToValueAtTime(0.16 * loud, at + 0.05)
  swell.gain.exponentialRampToValueAtTime(0.0001, at + LENGTH)
  mouth.connect(swell)
  swell.connect(ctx.destination)
  for (const [type, times, level] of [['sawtooth', 1, 1], ['square', 2, 0.25]] as const) {
    const voice = ctx.createOscillator()
    const part = ctx.createGain()
    voice.type = type
    part.gain.value = level
    voice.frequency.setValueAtTime(NOTE[0] * pitch * times, at)
    voice.frequency.exponentialRampToValueAtTime(NOTE[1] * pitch * times, at + LENGTH * 0.25)
    voice.frequency.exponentialRampToValueAtTime(NOTE[2] * pitch * times, at + LENGTH)
    voice.connect(part)
    part.connect(mouth)
    voice.start(at)
    voice.stop(at + LENGTH + 0.05)
  }
}

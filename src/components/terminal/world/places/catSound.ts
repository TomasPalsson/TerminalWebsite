import { liveContext } from '../../../../utils/audio'
import { sceneStore } from '../../sceneStore'

/** Beats a second of a purr's rattle, breathing in and breathing out */
const RATTLE = [27, 23]
/** Seconds for one breath in and out */
const BREATH = 1.5

/**
 * A purr for `seconds`: a slow rattle from the chest that swells and sinks with each breath. `near` is 0..1.
 * Made, not recorded; silent when sound is off.
 */
export function catPurrs(near: number, seconds: number) {
  const ctx = sceneStore.getState().sound ? liveContext() : null
  if (!ctx || near <= 0) return
  const t = ctx.currentTime
  const rattle = ctx.createOscillator()
  const chest = ctx.createBiquadFilter()
  const out = ctx.createGain()
  rattle.type = 'sawtooth'
  chest.type = 'lowpass'
  chest.frequency.value = 240
  chest.Q.value = 0.9
  const level = 0.16 * near
  out.gain.setValueAtTime(0.0001, t)
  // Louder on the way in than on the way out, breath after breath, and dying away at the end
  for (let at = 0; at < seconds; at += BREATH) {
    const fade = Math.min(1, (seconds - at) / 1.5)
    rattle.frequency.setValueAtTime(RATTLE[0], t + at)
    rattle.frequency.setValueAtTime(RATTLE[1], t + at + BREATH * 0.45)
    out.gain.linearRampToValueAtTime(level * fade, t + at + BREATH * 0.2)
    out.gain.linearRampToValueAtTime(level * 0.35 * fade, t + at + BREATH * 0.45)
    out.gain.linearRampToValueAtTime(level * 0.7 * fade, t + at + BREATH * 0.7)
    out.gain.linearRampToValueAtTime(level * 0.3 * fade, t + at + BREATH)
  }
  out.gain.linearRampToValueAtTime(0.0001, t + seconds + 0.2)
  rattle.connect(chest)
  chest.connect(out)
  out.connect(ctx.destination)
  rattle.start(t)
  rattle.stop(t + seconds + 0.25)
}

import { liveContext } from '../../../../utils/audio'
import { sceneStore } from '../../sceneStore'

/** A bleat: a buzzing throat pushed through two vowel-shaped filters, wobbling the way a sheep's does. `pitch` is the animal's own voice. */
export function baa(pitch: number) {
  if (!sceneStore.getState().sound) return
  const ctx = liveContext()
  if (!ctx) return
  const [t, length, base] = [ctx.currentTime, 0.9, 270 * pitch]
  const voice = ctx.createOscillator()
  voice.type = 'sawtooth'
  voice.frequency.setValueAtTime(base * 0.92, t)
  voice.frequency.linearRampToValueAtTime(base * 1.1, t + 0.14)
  voice.frequency.linearRampToValueAtTime(base * 0.8, t + length)
  const tremor = ctx.createOscillator()
  const tremorDepth = ctx.createGain()
  tremor.frequency.value = 26
  tremorDepth.gain.value = base * 0.07
  tremor.connect(tremorDepth)
  tremorDepth.connect(voice.frequency)
  const out = ctx.createGain()
  out.gain.setValueAtTime(0.0001, t)
  out.gain.exponentialRampToValueAtTime(0.16, t + 0.06)
  out.gain.setValueAtTime(0.16, t + length * 0.55)
  out.gain.exponentialRampToValueAtTime(0.0001, t + length)
  out.connect(ctx.destination)
  ;[[620, 880, 1], [1350, 1750, 0.55]].forEach(([from, to, level]) => {
    const filter = ctx.createBiquadFilter()
    const gain = ctx.createGain()
    filter.type = 'bandpass'
    filter.Q.value = 4
    filter.frequency.setValueAtTime(from * pitch ** 0.3, t)
    filter.frequency.linearRampToValueAtTime(to * pitch ** 0.3, t + length * 0.5)
    gain.gain.value = level
    voice.connect(filter)
    filter.connect(gain)
    gain.connect(out)
  })
  ;[voice, tremor].forEach((o) => {
    o.start(t)
    o.stop(t + length + 0.05)
  })
}

import { liveContext } from '../../../../utils/audio'
import { playRecording } from '../../../../utils/recordings'
import { sceneStore } from '../../sceneStore'

/** A soft rising trill with a flutter in it, the sound a fox makes when it is happy to be stroked */
export function chirr() {
  const ctx = sceneStore.getState().sound ? liveContext() : null
  if (!ctx) return
  const t = ctx.currentTime
  const voice = ctx.createOscillator()
  const flutter = ctx.createOscillator()
  const depth = ctx.createGain()
  const body = ctx.createGain()
  const level = ctx.createGain()
  voice.type = 'triangle'
  voice.frequency.setValueAtTime(520, t)
  voice.frequency.exponentialRampToValueAtTime(880, t + 0.35)
  voice.frequency.exponentialRampToValueAtTime(640, t + 0.95)
  flutter.frequency.value = 26
  depth.gain.value = 0.45
  body.gain.value = 0.55
  level.gain.setValueAtTime(0.0001, t)
  level.gain.exponentialRampToValueAtTime(0.1, t + 0.09)
  level.gain.exponentialRampToValueAtTime(0.0001, t + 1)
  flutter.connect(depth)
  depth.connect(body.gain)
  voice.connect(body)
  body.connect(level)
  level.connect(ctx.destination)
  for (const o of [voice, flutter]) {
    o.start(t)
    o.stop(t + 1.05)
  }
}

/** The visitor's call: two falling notes whistled through the teeth */
export function whistle() {
  const ctx = sceneStore.getState().sound ? liveContext() : null
  if (!ctx) return
  const t = ctx.currentTime
  ;[0, 0.22].forEach((at, i) => {
    const o = ctx.createOscillator()
    const g = ctx.createGain()
    o.type = 'sine'
    o.frequency.setValueAtTime(1500 - i * 260, t + at)
    o.frequency.exponentialRampToValueAtTime(1900 - i * 500, t + at + 0.16)
    g.gain.setValueAtTime(0.0001, t + at)
    g.gain.exponentialRampToValueAtTime(0.07, t + at + 0.03)
    g.gain.exponentialRampToValueAtTime(0.0001, t + at + 0.2)
    o.connect(g)
    g.connect(ctx.destination)
    o.start(t + at)
    o.stop(t + at + 0.25)
  })
}

/** How loud a recorded bark is played, to sit where the made yip did */
const BARK_GAIN = 0.07

/** A short happy yip, once the fox has come when called: a real fox's bark when it has been fetched */
export function yip() {
  const ctx = sceneStore.getState().sound ? liveContext() : null
  if (!ctx || playRecording('foxBark', { gain: BARK_GAIN, rate: 1.12 })) return
  const t = ctx.currentTime
  const o = ctx.createOscillator()
  const g = ctx.createGain()
  o.type = 'triangle'
  o.frequency.setValueAtTime(700, t)
  o.frequency.exponentialRampToValueAtTime(1250, t + 0.07)
  o.frequency.exponentialRampToValueAtTime(820, t + 0.2)
  g.gain.setValueAtTime(0.0001, t)
  g.gain.exponentialRampToValueAtTime(0.09, t + 0.02)
  g.gain.exponentialRampToValueAtTime(0.0001, t + 0.22)
  o.connect(g)
  g.connect(ctx.destination)
  o.start(t)
  o.stop(t + 0.25)
}

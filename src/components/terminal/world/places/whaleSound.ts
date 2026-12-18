import { liveContext } from '../../../../utils/audio'
import { hasRecording, playRecording, takesOf } from '../../../../utils/recordings'
import { seededRandom } from '../../random'
import { sceneStore } from '../../sceneStore'

/** Slower than real sound so a breach is felt before it is heard: 150 m/s */
export const SOUND_SPEED = 150

export const arrivesAfter = (distance: number) => distance / SOUND_SPEED

/** How loud things are from here: 1 at the shore, nothing from far inland */
export const hearing = (distance: number) => {
  const t = Math.min(1, Math.max(0, (150 - distance) / 100))
  return t * t * (3 - 2 * t)
}

export type Moan = { at: number; length: number; from: number; to: number }

/** A song: long gliding moans, each rising or falling a fifth or so, with room to breathe between */
export function songPlan(seed: number): Moan[] {
  const random = seededRandom(seed)
  const moans: Moan[] = []
  let at = 0
  let pitch = 150 + random() * 90
  for (let i = 0; i < 5 + Math.floor(random() * 4); i++) {
    const length = 2.6 + random() * 3.2
    // Falls from up high, climbs from down low, otherwise either
    const down = pitch > 300 || (pitch > 120 && random() < 0.5)
    const to = pitch * (down ? 0.6 + random() * 0.2 : 1.25 + random() * 0.5)
    moans.push({ at, length, from: pitch, to })
    pitch = to
    at += length * 0.8 + 0.4 + random() * 1.2
  }
  return moans
}

type Rig = { ctx: AudioContext; room: ConvolverNode; noise: AudioBuffer }
let rig: Rig | null = null

/** Long dark echo: noise that dies away over four seconds */
function makeRig(ctx: AudioContext): Rig {
  const length = Math.floor(ctx.sampleRate * 4.2)
  const echo = ctx.createBuffer(2, length, ctx.sampleRate)
  for (let c = 0; c < 2; c++) {
    const data = echo.getChannelData(c)
    for (let i = 0; i < length; i++) data[i] = (Math.random() * 2 - 1) * Math.exp((-3.6 * i) / length) * (1 - i / length)
  }
  const room = ctx.createConvolver()
  room.buffer = echo
  const wet = ctx.createGain()
  wet.gain.value = 1.4
  room.connect(wet)
  wet.connect(ctx.destination)
  const noise = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate)
  const n = noise.getChannelData(0)
  for (let i = 0; i < n.length; i++) n[i] = Math.random() * 2 - 1
  return { ctx, room, noise }
}

/** Sound only if the visitor has it on and the browser lets us; false and nothing otherwise */
function ready(): Rig | null {
  if (!sceneStore.getState().sound) return null
  const ctx = liveContext()
  if (!ctx || ctx.state !== 'running') return null
  if (!rig || rig.ctx !== ctx) rig = makeRig(ctx)
  return rig
}

/** Sends a source to the speakers and to the echo, gently */
function out(r: Rig, from: AudioNode, level: number, dry = 0.6) {
  const gain = r.ctx.createGain()
  gain.gain.value = level
  const soften = r.ctx.createBiquadFilter()
  soften.type = 'lowpass'
  soften.frequency.value = 1800
  from.connect(gain)
  gain.connect(soften)
  const direct = r.ctx.createGain()
  direct.gain.value = dry
  soften.connect(direct)
  direct.connect(r.ctx.destination)
  soften.connect(r.room)
}

function moan(r: Rig, m: Moan, start: number, level: number) {
  const { ctx } = r
  const t0 = start + m.at
  const body = ctx.createGain()
  body.gain.setValueAtTime(0.0001, t0)
  body.gain.exponentialRampToValueAtTime(1, t0 + m.length * 0.35)
  body.gain.exponentialRampToValueAtTime(0.0001, t0 + m.length)
  const vibrato = ctx.createOscillator()
  vibrato.frequency.value = 4.2
  const depth = ctx.createGain()
  depth.gain.value = m.from * 0.012
  vibrato.connect(depth)
  for (const [mult, type, gain] of [[1, 'sine', 1], [2.01, 'triangle', 0.35], [3.02, 'sine', 0.12]] as const) {
    const osc = ctx.createOscillator()
    osc.type = type
    osc.frequency.setValueAtTime(m.from * mult, t0)
    osc.frequency.exponentialRampToValueAtTime(m.to * mult, t0 + m.length)
    depth.connect(osc.detune)
    const g = ctx.createGain()
    g.gain.value = gain
    osc.connect(g)
    g.connect(body)
    osc.start(t0)
    osc.stop(t0 + m.length + 0.1)
  }
  vibrato.start(t0)
  vibrato.stop(t0 + m.length + 0.1)
  out(r, body, level, 0.5)
}

/** How loud the recorded song goes into the echo, against `level`, to sit where the made one did */
const SONG_GAIN = 1.4

/** A humpback recorded under water, through the same dark echo; `seed` picks the phrase. False when it has not been fetched */
function recordedSong(r: Rig, seed: number, level: number): boolean {
  if (!hasRecording('whaleSong')) return false
  const voice = r.ctx.createGain()
  out(r, voice, level * SONG_GAIN, 0.5)
  return playRecording('whaleSong', { take: seed % takesOf('whaleSong').length, spread: 0.04, delay: 0.1, out: voice })
}

/** A song from the deep, quiet and full of echo; `distance` from the whale to the listener. A real whale when it has been fetched, made moans until then */
export function playSong(seed: number, distance: number) {
  const level = hearing(distance) * 0.05
  const r = level > 0.002 ? ready() : null
  if (!r || recordedSong(r, seed, level)) return
  const start = r.ctx.currentTime + 0.1
  songPlan(seed).forEach((m) => moan(r, m, start, level))
}

/** The breath: a long soft rush of air through the blowhole, a moment after the mist */
export function playBlow(distance: number) {
  const r = ready()
  const level = hearing(distance + 40) * 0.4
  if (!r || level < 0.003) return
  const at = r.ctx.currentTime + arrivesAfter(distance)
  const src = r.ctx.createBufferSource()
  src.buffer = r.noise
  src.loop = true
  const band = r.ctx.createBiquadFilter()
  band.type = 'bandpass'
  band.frequency.setValueAtTime(1100, at)
  band.frequency.exponentialRampToValueAtTime(380, at + 0.9)
  band.Q.value = 0.9
  const env = r.ctx.createGain()
  env.gain.setValueAtTime(0.0001, at)
  env.gain.exponentialRampToValueAtTime(1, at + 0.08)
  env.gain.exponentialRampToValueAtTime(0.0001, at + 1.1)
  src.connect(band)
  band.connect(env)
  out(r, env, level, 0.8)
  src.start(at)
  src.stop(at + 1.2)
}

/** The boom of the whale coming down on the sea, late by as long as the sound takes */
export function playBoom(distance: number, power = 1) {
  const r = ready()
  const level = hearing(distance - 30) * 0.4 * power
  if (!r || level < 0.003) return
  const at = r.ctx.currentTime + arrivesAfter(distance)
  const thud = r.ctx.createOscillator()
  thud.type = 'sine'
  thud.frequency.setValueAtTime(84, at)
  thud.frequency.exponentialRampToValueAtTime(28, at + 1.4)
  const env = r.ctx.createGain()
  env.gain.setValueAtTime(0.0001, at)
  env.gain.exponentialRampToValueAtTime(1, at + 0.03)
  env.gain.exponentialRampToValueAtTime(0.0001, at + 1.8)
  thud.connect(env)
  const crash = r.ctx.createBufferSource()
  crash.buffer = r.noise
  const low = r.ctx.createBiquadFilter()
  low.type = 'lowpass'
  low.frequency.setValueAtTime(900, at)
  low.frequency.exponentialRampToValueAtTime(120, at + 1.6)
  const crashEnv = r.ctx.createGain()
  crashEnv.gain.setValueAtTime(0.0001, at)
  crashEnv.gain.exponentialRampToValueAtTime(0.8, at + 0.05)
  crashEnv.gain.exponentialRampToValueAtTime(0.0001, at + 2.2)
  crash.connect(low)
  low.connect(crashEnv)
  out(r, env, level, 0.9)
  out(r, crashEnv, level * 0.8, 0.9)
  thud.start(at)
  thud.stop(at + 1.9)
  crash.start(at)
  crash.stop(at + 1)
}

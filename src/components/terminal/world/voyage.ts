import * as THREE from 'three'
import { liveContext } from '../../../utils/audio'
import { sceneStore } from '../sceneStore'
import { FADE_SECONDS, travel } from './place'
import { PLACES, groundAt } from './terrain'
import { hushWorld } from './worldAudio'

/**
 * The rocket trip: lift-off from the pad (places/Launchpad), then space and the moon (space/Space).
 * Each part drives the camera itself; any key or click brings the walker home to the pad.
 */

/** Where the rocket stands, and where the walker is set down on coming home */
export const PAD = { x: PLACES.launchpad.x, z: PLACES.launchpad.z }
export const padGround = () => groundAt(PAD.x, PAD.z)

/** Seconds into the lift-off */
export const LAUNCH = { ignition: 4, liftoff: 5, ride: 9, dark: 15.5 } as const

/** A caption at a time, `null` clears it */
export type Cue = [seconds: number, caption: string | null]

/** Runs a timeline of captions: call every frame with the time; says each only once */
export function cueSheet(cues: Cue[]) {
  let next = 0
  return (t: number) => {
    while (next < cues.length && t >= cues[next][0]) sceneStore.setState({ voyageCaption: cues[next++][1] })
  }
}

const heard = () => sceneStore.getState().sound

/** Brown noise through a low filter, swelling in and dying away: the engines */
export function rumble(seconds: number): () => void {
  const ctx = heard() ? liveContext() : null
  if (!ctx) return () => {}
  const data = new Float32Array(ctx.sampleRate * 2)
  let brown = 0
  for (let i = 0; i < data.length; i++) data[i] = brown = (brown + 0.02 * (Math.random() * 2 - 1)) / 1.02
  const buffer = ctx.createBuffer(1, data.length, ctx.sampleRate)
  buffer.copyToChannel(data, 0)
  const source = Object.assign(ctx.createBufferSource(), { buffer, loop: true })
  const low = Object.assign(ctx.createBiquadFilter(), { type: 'lowpass' })
  low.frequency.value = 240
  const gain = ctx.createGain()
  const now = ctx.currentTime
  gain.gain.setValueAtTime(0, now)
  gain.gain.linearRampToValueAtTime(5, now + 1.6)
  gain.gain.setTargetAtTime(0, now + seconds, 1.4)
  source.connect(low).connect(gain).connect(ctx.destination)
  source.start()
  return () => {
    gain.gain.cancelScheduledValues(ctx.currentTime)
    gain.gain.setTargetAtTime(0, ctx.currentTime, 0.2)
    source.stop(ctx.currentTime + 1)
  }
}

/** A slow chord for space, with a gentle shimmer on top */
export function drone(): () => void {
  const ctx = heard() ? liveContext() : null
  if (!ctx) return () => {}
  const out = ctx.createGain()
  out.gain.setValueAtTime(0, ctx.currentTime)
  out.gain.linearRampToValueAtTime(0.07, ctx.currentTime + 4)
  out.connect(ctx.destination)
  const voices = [110, 164.8, 220, 277.2, 329.6].map((hz, i) => {
    const o = Object.assign(ctx.createOscillator(), { type: i > 2 ? 'sine' : 'triangle' })
    o.frequency.value = hz
    o.detune.value = (i - 2) * 4
    const wobble = Object.assign(ctx.createOscillator(), { type: 'sine' })
    wobble.frequency.value = 0.05 + i * 0.03
    const depth = ctx.createGain()
    depth.gain.value = 0.5
    const level = ctx.createGain()
    level.gain.value = i > 2 ? 0.35 : 1
    wobble.connect(depth).connect(level.gain)
    o.connect(level).connect(out)
    o.start()
    wobble.start()
    return [o, wobble]
  })
  return () => {
    out.gain.setTargetAtTime(0, ctx.currentTime, 0.4)
    voices.flat().forEach((o) => o.stop(ctx.currentTime + 2))
  }
}

/** The camera the trip flies, so the overlay outside the canvas can bring it home */
export const trip: { camera: THREE.Camera | null } = { camera: null }

/** `scene moon`: out of the door if need be, then straight onto the rocket once the world is showing */
export async function flyToMoon() {
  if (sceneStore.getState().voyage) return
  if (sceneStore.getState().place !== 'world') void travel('world')
  await new Promise<void>((done) => {
    const ready = () => {
      const s = sceneStore.getState()
      if (s.place !== 'world' || s.travelling || !trip.camera) return
      stop()
      done()
    }
    const stop = sceneStore.subscribe(ready)
    ready()
  })
  sceneStore.setState({ voyage: 'launch' })
}

/** Fades out, sets the walker down beside the pad facing the rocket, fades in */
export function endVoyage() {
  const { voyage, travelling } = sceneStore.getState()
  const camera = trip.camera
  if (!voyage || travelling || !camera) return
  sceneStore.setState({ travelling: true })
  setTimeout(() => {
    const at = new THREE.Vector3(PAD.x + 9, 0, PAD.z + 9)
    at.y = groundAt(at.x, at.z) + 1.62
    camera.position.copy(at)
    // Up was the moon's; straighten it before turning to the pad, or the walker comes home leaning
    camera.up.set(0, 1, 0)
    camera.lookAt(PAD.x, at.y + 3, PAD.z)
    hushWorld(false)
    sceneStore.setState({ voyage: null, voyageCaption: null })
    setTimeout(() => sceneStore.setState({ travelling: false }), 300)
  }, FADE_SECONDS * 1000)
}

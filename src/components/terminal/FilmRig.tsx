'use client'

import { useEffect, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import { musicTime } from '../../utils/roomAudio'
import { SHOT_SECONDS, frameAt, shotsFor, type Frame } from './film'
import { loadWorld } from './world/place'
import { reactions } from './reactions'
import { prefersReducedMotion } from './CameraRig'
import { sceneStore, useSceneStore } from './sceneStore'
import { useTouchDevice } from './useTouchDevice'

/** Black frame over the canvas; the rig sets its opacity every frame, which React state could not keep up with */
export const filmCurtain: { current: HTMLDivElement | null } = { current: null }

/** The cat looks up this long into its shot */
const CAT_WAKES = 2
/** The whale is called this long before her shot */
const WHALE_LEAD = 0.5

/** Everything the next shot needs changes in the black between the two */
function setStage({ shot }: Frame, into: number) {
  const { place } = sceneStore.getState()
  const wanted = shot.place ?? 'room'
  if (place !== wanted) sceneStore.setState({ place: wanted })
  // She needs a moment to come up
  if (shot.id === 'out-lighthouse' && into > SHOT_SECONDS - WHALE_LEAD) void import('./world/places/Whale').then((m) => m.callWhale())
  const storm = shot.id === 'out-whale' || shot.id === 'out-home'
  if (sceneStore.getState().storm !== storm) sceneStore.setState({ storm })
}

/** Plays the film once, then hands the camera back at the desk */
export default function FilmRig() {
  const film = useSceneStore((s) => s.film)
  const walk = useSceneStore((s) => s.walk)
  const touch = useTouchDevice()
  const seconds = useRef(0)
  const woken = useRef(false)

  useEffect(() => {
    seconds.current = 0
    woken.current = false
    // The second half is outdoors
    if (film) void loadWorld()
  }, [film])

  // Getting up to walk ends it
  useEffect(() => {
    if (walk && film) sceneStore.setState({ film: false })
  }, [walk, film])

  useFrame(({ camera }, delta) => {
    if (!film) return
    const heard = musicTime()
    // Follows the music where there is some, so a slow moment does not put the cuts off the beat
    if (heard !== null && heard > seconds.current - 0.25 && heard < seconds.current + 8) seconds.current = heard
    // Otherwise a stalled frame must not skip half a shot
    else seconds.current += Math.min(delta, 0.1)
    const frame = frameAt(shotsFor(touch), seconds.current, prefersReducedMotion())
    if (!frame) {
      sceneStore.setCamera('default')
      return
    }
    setStage(frame, seconds.current % SHOT_SECONDS)
    camera.position.set(...frame.position)
    camera.lookAt(...frame.target)
    if (filmCurtain.current) filmCurtain.current.style.opacity = String(frame.black)
    if (sceneStore.getState().filmShot !== frame.shot.id) sceneStore.setState({ filmShot: frame.shot.id })
    if (frame.shot.id === 'cat' && !woken.current && seconds.current % SHOT_SECONDS > CAT_WAKES) {
      woken.current = true
      reactions.cat += 1
    }
  })

  return null
}

'use client'

import { useEffect, useRef } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import * as THREE from 'three'
import { playFx } from '../../../utils/roomFx'
import { sceneStore, useSceneStore } from '../sceneStore'
import { carry, isCarrying, letGo, pickUp } from './carry'
import { knock, sendHome, stepBody, type Body } from './physics'
import { setPhotoCanvas } from './photo'
import { handles, isReachable, perform, point, unpoint, type Handle } from './touches'

const REACH = 3
/** Held longer than this many seconds, a press on foot picks the thing up instead of touching it */
const LIFT = 0.16
const THROW = 3.4
const CENTRE = new THREE.Vector2(0, 0)
/** Longest step the physics takes at once */
const STEP = 1 / 60

/** What the crosshair is on */
let aimed: Handle | null = null

/** Touches what is under the crosshair; false when there is nothing there */
export function touchAimed(): boolean {
  if (!aimed) return false
  perform(aimed)
  return true
}

/** Puts everything that was thrown about back in its place */
export const tidyUp = () => handles.forEach(({ body }) => body && sendHome(body))

function aim(raycaster: THREE.Raycaster, camera: THREE.Camera): Handle | null {
  raycaster.setFromCamera(CENTRE, camera)
  raycaster.far = REACH
  const { place } = sceneStore.getState()
  const targets = [...handles.values()].filter((h) => h.place === place && isReachable(h.touch, true)).map((h) => h.hit)
  const [first] = raycaster.intersectObjects(targets, false)
  return first ? handles.get(first.object) ?? null : null
}

/** On foot: a click touches, holding the button carries, letting go throws */
function useHands(walk: boolean) {
  const get = useThree((s) => s.get)
  useEffect(() => {
    if (!walk) return
    let lift: ReturnType<typeof setTimeout> | undefined
    let target: Handle | null = null
    const onDown = (e: MouseEvent) => {
      if (e.button !== 0 || !document.pointerLockElement || !aimed) return
      target = aimed
      lift = setTimeout(() => target?.body && pickUp(target, get().camera), LIFT * 1000)
    }
    const onUp = () => {
      clearTimeout(lift)
      if (isCarrying()) {
        const { x, y, z } = get().camera.getWorldDirection(new THREE.Vector3()).multiplyScalar(THROW)
        letGo({ x, y: y + 0.9, z })
      } else if (target) perform(target)
      target = null
    }
    document.addEventListener('mousedown', onDown)
    document.addEventListener('mouseup', onUp)
    return () => {
      clearTimeout(lift)
      letGo()
      document.removeEventListener('mousedown', onDown)
      document.removeEventListener('mouseup', onUp)
    }
  }, [walk, get])
}

function advance(bodies: Body[], dt: number, gravity: boolean): number {
  let loudest = 0
  bodies.forEach((body) => {
    if (body.asleep) return
    loudest = Math.max(loudest, stepBody(body, dt, gravity))
    if (knock(body, bodies).length) loudest = Math.max(loudest, 1.5)
  })
  return loudest
}

/** Runs the physics, the crosshair and the camera's shutter for everything touchable */
export function TouchWorld() {
  const walk = useSceneStore((s) => s.walk)
  const canvas = useThree((s) => s.gl.domElement)
  const raycaster = useRef(new THREE.Raycaster())
  const quietUntil = useRef(0)
  const frame = useRef(0)
  useHands(walk)

  useEffect(() => {
    setPhotoCanvas(canvas)
    return () => setPhotoCanvas(null)
  }, [canvas])

  useEffect(
    () => () => {
      aimed = null
      unpoint()
    },
    [walk]
  )

  useFrame(({ camera, clock }, delta) => {
    if (walk && isCarrying()) carry(camera, { x: 0.12, y: -0.12 })
    // Ten looks a second are plenty for a label
    if (walk && (frame.current = (frame.current + 1) % 6) === 0) {
      aimed = isCarrying() ? aimed : aim(raycaster.current, camera)
      if (aimed) point(aimed.touch.label)
      else unpoint()
    }
    const bodies = [...handles.values()].flatMap((h) => h.body ?? [])
    if (bodies.every((b) => b.asleep)) return
    const { gravity, sound } = sceneStore.getState()
    let loudest = 0
    for (let left = Math.min(delta, 0.1); left > 1e-4; left -= STEP) loudest = Math.max(loudest, advance(bodies, Math.min(left, STEP), gravity))
    if (loudest < 0.8 || !sound || clock.elapsedTime < quietUntil.current) return
    quietUntil.current = clock.elapsedTime + 0.09
    playFx(sceneStore.getState().place === 'world' ? 'crunchSnow' : loudest > 2.4 ? 'thud' : 'tap')
  })
  return null
}

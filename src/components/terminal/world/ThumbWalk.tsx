'use client'

import React, { useEffect, useRef } from 'react'
import { useThree } from '@react-three/fiber'
import * as THREE from 'three'
import { useSceneStore } from '../sceneStore'
import { thumbMoved } from '../thumbHint'
import { useTouchDevice } from '../useTouchDevice'
import { walkPad } from './walkPad'

/** Pixels of thumb travel for full speed, and radians of turn per pixel */
const REACH = 56
const TURN = 0.0046

const EULER = new THREE.Euler(0, 0, 0, 'YXZ')

/** A thumb on the glass: where it came down, and (for the hint that says how to walk) where it was last */
type Thumb = { id: number; x: number; y: number; lastX: number; lastY: number }

/** On phones: the left half of the screen is a stick that appears under the thumb, the right half looks around */
export function ThumbWalk() {
  const walk = useSceneStore((s) => s.walk)
  const touch = useTouchDevice()
  const get = useThree((s) => s.get)
  const canvas = useThree((s) => s.gl.domElement)
  const stick = useRef<Thumb | null>(null)
  const look = useRef<Thumb | null>(null)

  useEffect(() => {
    if (!walk || !touch) return
    const onDown = (e: PointerEvent) => {
      const box = canvas.getBoundingClientRect()
      const thumb = { id: e.pointerId, x: e.clientX, y: e.clientY, lastX: e.clientX, lastY: e.clientY }
      if (e.clientX - box.left < box.width * 0.45 && !stick.current) stick.current = thumb
      else if (!look.current) look.current = thumb
    }
    const onMove = (e: PointerEvent) => {
      if (e.pointerId === stick.current?.id) {
        const [x, y] = [(e.clientX - stick.current.x) / REACH, (e.clientY - stick.current.y) / REACH]
        const far = Math.max(1, Math.hypot(x, y))
        Object.assign(walkPad, { x: x / far, y: y / far })
        thumbMoved('walk', Math.hypot(e.clientX - stick.current.lastX, e.clientY - stick.current.lastY))
        Object.assign(stick.current, { lastX: e.clientX, lastY: e.clientY })
      }
      if (e.pointerId !== look.current?.id) return
      const { camera } = get()
      EULER.setFromQuaternion(camera.quaternion)
      EULER.y += (e.clientX - look.current.x) * TURN
      EULER.x = THREE.MathUtils.clamp(EULER.x + (e.clientY - look.current.y) * TURN, -1.4, 1.4)
      camera.quaternion.setFromEuler(EULER)
      thumbMoved('look', Math.hypot(e.clientX - look.current.x, e.clientY - look.current.y))
      look.current.x = e.clientX
      look.current.y = e.clientY
    }
    const onUp = (e: PointerEvent) => {
      if (e.pointerId === look.current?.id) look.current = null
      if (e.pointerId !== stick.current?.id) return
      stick.current = null
      Object.assign(walkPad, { x: 0, y: 0 })
    }
    // Or the browser takes the drag for scrolling, and the thumb is lost
    canvas.style.setProperty('touch-action', 'none')
    canvas.addEventListener('pointerdown', onDown)
    window.addEventListener('pointermove', onMove)
    window.addEventListener('pointerup', onUp)
    window.addEventListener('pointercancel', onUp)
    return () => {
      canvas.style.removeProperty('touch-action')
      canvas.removeEventListener('pointerdown', onDown)
      window.removeEventListener('pointermove', onMove)
      window.removeEventListener('pointerup', onUp)
      window.removeEventListener('pointercancel', onUp)
      stick.current = look.current = null
      Object.assign(walkPad, { x: 0, y: 0 })
    }
  }, [walk, touch, canvas, get])
  return null
}

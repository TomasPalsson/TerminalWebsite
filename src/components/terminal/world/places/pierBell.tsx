'use client'

import React, { useMemo, useRef } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import * as THREE from 'three'
import { Touchable } from '../../touch/Touchable'
import { BELL } from './pierLayout'
import { BELL_PIECE } from './pierMoving'
import { bell } from './pierSound'
import type { Strand } from './pierStrand'

/** How far the bell has swung, `seconds` after it was struck: wide and slow, dying away */
export const swing = (seconds: number) => 0.55 * Math.exp(-seconds / 2.4) * Math.sin(seconds * 5.2)

/** Past this long the swing is under a hair's breadth and the bell is left alone */
const RINGING = 14
const [SPIN, AT] = [new THREE.Matrix4(), new THREE.Vector3(BELL.x, BELL.y, BELL.z)]
const AXIS = new THREE.Vector3(0, 0, 1)
/** The pull rope hangs about a metre: the hit box is the bell and its rope */
const HIT_AT: [number, number, number] = [BELL.x, BELL.y - 0.48, BELL.z]
const HIT_SIZE: [number, number, number] = [0.5, 1.0, 0.5]

/** The pier's bell on its gallows: a pull on the rope sets it swinging and ringing. It is drawn inside the lines' geometry. */
export function PierBell({ lines }: { lines: Strand }) {
  const struck = useRef(-100)
  const placed = useRef(false)
  useFrame(({ clock }) => {
    const since = clock.elapsedTime - struck.current
    if (placed.current && since > RINGING) return
    placed.current = since > RINGING
    lines.move(BELL_PIECE, SPIN.makeRotationAxis(AXIS, swing(since)).setPosition(AT))
  })
  const clock = useThree((s) => s.clock)
  const touch = useMemo(
    () => ({
      label: 'Pier bell · ring it',
      act: () => {
        struck.current = clock.elapsedTime
        placed.current = false
        bell()
      },
    }),
    [clock]
  )
  return <Touchable touch={touch} at={HIT_AT} size={HIT_SIZE} />
}

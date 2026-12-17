'use client'

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import { Touchable } from '../../touch/Touchable'
import { WATER_SPOT, driveRings, floatPose, placeFish } from './pierCast'
import { catchGeometry } from './pierCatch'
import { Fishing, type FishingEvent } from './pierFishing'
import { PX, ROD_TIP, TOP, Z1 } from './pierLayout'
import { makeBurstMaterial } from './pierRipples'
import { flop, splash, whirr } from './pierSound'
import { LINE } from './pierLines'
import { FLOAT_PIECE } from './pierMoving'
import type { Strand } from './pierStrand'

/** Where the rod, its rest and the line are touched: a box round the butt and the fork, a little in front of the bench */
const HIT_AT: [number, number, number] = [PX + 0.8, TOP + 0.55, Z1 + 1.3]
const HIT_SIZE: [number, number, number] = [0.45, 1.2, 2.0]

const [FLOAT_AT, TIP, END, FLOAT_MOVE] = [new THREE.Vector3(), new THREE.Vector3(...ROD_TIP), new THREE.Vector3(), new THREE.Matrix4()]

const sounds: Partial<Record<FishingEvent, () => void>> = {
  cast: whirr,
  splash: () => splash(0.35),
  bite: () => splash(0.75),
  land: () => splash(1),
  thud: flop,
  escape: () => splash(0.4),
}

/** The rod you can cast: line and float in the air and on the water, the bite, and the fish leaping onto the planks */
export function PierAngler({ lines }: { lines: Strand }) {
  const [rod] = useState(() => new Fishing())
  const [caught, setCaught] = useState(() => rod.caught)
  const fish = useRef<THREE.Mesh>(null)
  const rings = useRef<THREE.Mesh<THREE.PlaneGeometry, THREE.ShaderMaterial>>(null)
  const burstMaterial = useMemo(() => makeBurstMaterial(), [])
  useEffect(() => () => burstMaterial.dispose(), [burstMaterial])

  const react = useCallback(
    (event: FishingEvent | null) => {
      if (!event) return
      sounds[event]?.()
      setCaught(rod.caught)
    },
    [rod]
  )

  useFrame(({ clock }, delta) => {
    react(rod.tick(Math.min(delta, 0.1)))
    const t = clock.elapsedTime
    const sag = floatPose(rod, t, FLOAT_AT)
    lines.move(FLOAT_PIECE, FLOAT_MOVE.makeTranslation(FLOAT_AT.x, FLOAT_AT.y, FLOAT_AT.z))
    END.copy(FLOAT_AT).y += 0.16
    lines.update(LINE, TIP, END, sag)
    if (fish.current) placeFish(fish.current, rod)
    if (rings.current) driveRings(rings.current, rod)
  })

  // The label is read whenever the crosshair or pointer asks, so it can change without the rod being re-registered
  const touch = useMemo(() => ({ get label() { return rod.label() }, act: () => react(rod.touch()) }), [react, rod])
  return (
    <>
      <Touchable touch={touch} at={HIT_AT} size={HIT_SIZE} />
      <mesh ref={fish} geometry={catchGeometry(caught?.id ?? 'herring')} visible={false} castShadow raycast={() => null}>
        <meshStandardMaterial vertexColors roughness={0.35} metalness={0.25} />
      </mesh>
      <mesh ref={rings} visible={false} position={[WATER_SPOT.x, WATER_SPOT.y + 0.003, WATER_SPOT.z]} rotation={[-Math.PI / 2, 0, 0]} material={burstMaterial} raycast={() => null}>
        <planeGeometry args={[2.6, 2.6]} />
      </mesh>
    </>
  )
}

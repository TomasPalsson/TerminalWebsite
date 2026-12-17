'use client'

import React, { Suspense, useEffect, useState } from 'react'
import { Model } from '../SceneModels'
import { Curtains } from './Curtains'
import { Door } from './Door'
import { HangingPlants } from './HangingPlants'
import { HiFi } from './HiFi'
import { useSceneStore } from '../sceneStore'
import { MODEL_TOUCH, TOUCH } from '../touch/things'
import { Touchable } from '../touch/Touchable'
import { AROUND_ROOM, BEHIND, ON_DESK, type Placement } from './placements'
import { TelevisionPicture } from './Screens'
import { ServerRack } from './ServerRack'
import { ReadingCorner } from './ReadingCorner'
import { Stove } from './Stove'
import { StringLights } from './StringLights'
import { WallMap } from './WallMap'

export function Placed({ model, at, turn = 0, scale = 1 }: Placement) {
  const piece = <Model name={model} rotation={typeof turn === 'number' ? [0, turn, 0] : turn} scale={scale} />
  const touch = MODEL_TOUCH[model]
  return touch ? <Touchable touch={touch} at={at}>{piece}</Touchable> : <group position={at}>{piece}</group>
}

const forDevice = (list: Placement[], touch: boolean) => (touch ? list.filter((p) => !p.detail) : list)

/** Each prop is its own FloatGroup child, so it drifts by itself when gravity is off */
export const deskProps = (touch: boolean) => forDevice(ON_DESK, touch).map((p) => <Placed key={p.model} {...p} />)

/** Seconds after the room opens before the wall behind the visitor loads: past the opening shot, which never sees it */
const BEHIND_DELAY = 7

function useLater(ready: boolean, seconds: number): boolean {
  const [due, setDue] = useState(false)
  useEffect(() => {
    if (!ready) return
    const timer = setTimeout(() => setDue(true), seconds * 1000)
    return () => clearTimeout(timer)
  }, [ready, seconds])
  return due
}

/** Everything that makes the room lived in. Phones get less: nobody walks there, and small things are lost. */
export function Dressing({ touch, ready }: { touch: boolean; ready: boolean }) {
  const walking = useSceneStore((s) => s.walk || s.film)
  const behind = useLater(ready, BEHIND_DELAY) || walking
  return (
    <>
      <Curtains />
      <HangingPlants />
      <StringLights />
      <Touchable touch={TOUCH.rack}>
        <ServerRack />
      </Touchable>
      <Suspense fallback={null}>
        {forDevice(AROUND_ROOM, touch).map((p) => (
          <Placed key={p.model} {...p} />
        ))}
        <HiFi />
        <TelevisionPicture />
      </Suspense>
      {!touch && (
        <>
          <Touchable touch={TOUCH.door}>
            <Door />
          </Touchable>
          <WallMap />
          <Stove />
          <ReadingCorner />
          <Suspense fallback={null}>
            {behind && BEHIND.map((p) => <Placed key={`${p.model}${p.at[0]}`} {...p} />)}
          </Suspense>
        </>
      )}
    </>
  )
}

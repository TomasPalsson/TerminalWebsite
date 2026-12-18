'use client'

import React, { Suspense, useEffect, useRef, useState } from 'react'
import { useThree } from '@react-three/fiber'
import type * as THREE from 'three'
import { useSceneStore } from '../sceneStore'
import { loadWorld } from './place'
import { backstage, noProgress, useWorldWanted, whenReady, type Progress } from './staging'

/** Only fetched by those who get up to walk */
const World = React.lazy(loadWorld)

type ActivityProps = { mode: 'visible' | 'hidden'; children: React.ReactNode }
/**
 * Keeps what is inside it built but asleep: drawn up by React in spare moments, with no effect run and no frame
 * taken until it is shown. A React without it builds the world at the door instead, as it always did.
 */
const Activity = (React as unknown as { Activity?: React.ComponentType<ActivityProps> }).Activity

/** Pieces asked for at a time once somebody stands waiting in the dark: fewer pauses, and still none of them long */
const HURRY = 3

/**
 * Asks for more of the world each time what was asked for has been put together: one piece at a time while it is
 * asleep, and has that piece's shaders compiled; a few at a time once it is awake. Ends past the last piece.
 */
function useStages(asleep: boolean, progress: Progress, wings: React.RefObject<THREE.Group | null>): number {
  const get = useThree((s) => s.get)
  const [upTo, setUpTo] = useState(1)
  useEffect(() => {
    if (upTo > backstage.total) return
    const next = () => {
      const world = wings.current?.children[0]
      if (asleep && world && progress.scans) backstage.warm?.(get(), world, upTo, progress.scans)
      setUpTo(upTo + (asleep ? 1 : HURRY))
    }
    return whenReady(() => progress.built >= upTo, next, asleep)
  }, [upTo, asleep, progress, wings, get])
  return upTo
}

/** One visit's world: piece by piece while still indoors, awake once outside */
function Staged({ outdoors }: { outdoors: boolean }) {
  const wings = useRef<THREE.Group>(null)
  const [progress] = useState(noProgress)
  const upTo = useStages(!outdoors, progress, wings)
  const world = (
    <Suspense fallback={null}>
      <World upTo={upTo} progress={progress} />
    </Suspense>
  )
  return <group ref={wings}>{Activity ? <Activity mode={outdoors ? 'visible' : 'hidden'}>{world}</Activity> : world}</group>
}

/**
 * Counts the times somebody has come back in. The world that was walked in is taken down then, and the next one
 * starts from nothing: every place may trust that being put away is for good.
 */
function useVisit(outdoors: boolean): number {
  const [visit, setVisit] = useState(0)
  const [was, setWas] = useState(outdoors)
  if (was !== outdoors) {
    setWas(outdoors)
    if (!outdoors) setVisit(visit + 1)
  }
  return visit
}

/** The world behind the door: there when outside, and being built out of sight from the moment the door may be next */
export const Backstage = React.memo(function Backstage() {
  const outdoors = useSceneStore((s) => s.place === 'world')
  const wanted = useWorldWanted()
  const visit = useVisit(outdoors)
  if (!outdoors && !(Activity && wanted)) return null
  return <Staged key={visit} outdoors={outdoors} />
})

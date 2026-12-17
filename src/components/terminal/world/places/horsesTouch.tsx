'use client'

import React, { useMemo, useState } from 'react'
import type * as THREE from 'three'
import { Touchable } from '../../touch/Touchable'
import type { Touch } from '../../touch/touches'

export type Act = 'stroke' | 'feed' | 'tolt'

type Props = {
  index: number
  name: string
  act: (what: Act, index: number) => void
  bodyRef: (g: THREE.Group | null) => void
  headRef: (g: THREE.Group | null) => void
}

/** Two places to touch a horse: the head, which takes a stroke and then an apple by turns, and the body, which asks for a tolt */
export function HorseTouch({ index, name, act, bodyRef, headRef }: Props) {
  const [apple, setApple] = useState(false)
  const head = useMemo<Touch>(
    () => ({
      label: `${name} · ${apple ? 'offer an apple' : 'stroke'}`,
      act: () => {
        act(apple ? 'feed' : 'stroke', index)
        setApple(!apple)
      },
    }),
    [name, apple, act, index]
  )
  const body = useMemo<Touch>(() => ({ label: `${name} · tolt`, act: () => act('tolt', index) }), [name, act, index])
  return (
    <>
      <group ref={headRef}>
        <Touchable touch={head} size={[0.46, 0.5, 0.56]} />
      </group>
      <group ref={bodyRef}>
        <Touchable touch={body} at={[0, 1.0, -0.1]} size={[0.8, 0.8, 1.25]} />
      </group>
    </>
  )
}

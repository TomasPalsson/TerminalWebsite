'use client'

import React, { useMemo } from 'react'
import { useFrame } from '@react-three/fiber'
import { sceneStore } from '../sceneStore'
import { groundCover } from './groundCoverRing'

/** Frozen grass and dry stalks in the snow round the walker (groundCoverRing.ts) */
export function GroundCover() {
  const cover = useMemo(() => groundCover(), [])
  useFrame(({ camera }) => cover.ring.step(camera.position.x, camera.position.z, sceneStore.getState().quality))
  return (
    <>
      {cover.meshes.map((mesh) => (
        <primitive key={mesh.uuid} object={mesh} />
      ))}
    </>
  )
}

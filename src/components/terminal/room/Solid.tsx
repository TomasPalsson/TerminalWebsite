'use client'

import React, { useMemo } from 'react'
import * as THREE from 'three'
import { grainTexture, mergeParts, type Part } from './geometry'

type Finish = { roughness?: number; metalness?: number; bump?: number }

/** Turns a parts list into a component that draws it as one mesh */
export const solid = (build: () => Part[], { roughness = 0.6, metalness = 0, bump = 0.2 }: Finish = {}) =>
  function Solid() {
    const geometry = useMemo(() => mergeParts(build()), [])
    return (
      <mesh geometry={geometry} castShadow receiveShadow>
        <meshStandardMaterial vertexColors roughness={roughness} metalness={metalness} bumpMap={grainTexture()} bumpScale={bump} side={THREE.DoubleSide} />
      </mesh>
    )
  }

'use client'

import React, { useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'

const VERT = /* glsl */ `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`
const FRAG = /* glsl */ `
  uniform vec3 uColor;
  uniform float uLevel;
  varying vec2 vUv;
  void main() {
    float d = clamp(length(vUv - 0.5) * 2.0, 0.0, 1.0);
    float pool = pow(1.0 - d, 2.2);
    gl_FragColor = vec4(uColor * pool * uLevel, 1.0);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`

/** The paint of a pool, for whoever lays many of one colour as a single mesh; its brightness is `uLevel` */
export function glowMaterial(color: string): THREE.ShaderMaterial {
  const uniforms = { uColor: { value: new THREE.Color(color) }, uLevel: { value: 0 } }
  return new THREE.ShaderMaterial({ vertexShader: VERT, fragmentShader: FRAG, uniforms, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending })
}

type GlowProps = {
  at: [number, number, number]
  size: [number, number]
  color: string
  turn?: [number, number, number]
  /** Brightness; a function is asked every frame, for things that flicker */
  level: number | (() => number)
}

/** A pool of light painted on a surface: every real light is paid for by every pixel of the room, this only by its own */
export function Glow({ at, size, color, turn = [0, 0, 0], level }: GlowProps) {
  const material = useRef<THREE.ShaderMaterial>(null)
  const uniforms = useMemo(() => ({ uColor: { value: new THREE.Color(color) }, uLevel: { value: 0 } }), [color])
  useFrame(() => {
    if (material.current) material.current.uniforms.uLevel.value = typeof level === 'number' ? level : level()
  })
  return (
    <mesh position={at} rotation={turn} raycast={() => null}>
      <planeGeometry args={size} />
      <shaderMaterial ref={material} vertexShader={VERT} fragmentShader={FRAG} uniforms={uniforms} transparent depthWrite={false} blending={THREE.AdditiveBlending} />
    </mesh>
  )
}

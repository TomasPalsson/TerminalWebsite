'use client'

import React, { useEffect, useMemo, useRef } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import * as THREE from 'three'
import type { AmbientEffectsProps } from '../../types/terminal3d'
import { seededRandom } from './random'

const DUST_COUNT = 260
const DUST_BOX = new THREE.Vector3(3.2, 1.6, 2.6)

/** Motes drift on the GPU and only show where the lamp or the window catches them */
const DUST_VERT = /* glsl */ `
  uniform float uTime;
  uniform vec3 uBox;
  uniform float uScale;
  uniform float uLamp;
  attribute vec4 aSeed;
  varying vec3 vColor;
  varying float vAlpha;
  void main() {
    vec3 p = aSeed.xyz * uBox;
    p += vec3(sin(uTime * 0.11 + aSeed.w * 40.0) * 0.12, uTime * 0.006 * (aSeed.w - 0.3), cos(uTime * 0.09 + aSeed.x * 30.0) * 0.12);
    p = mod(p, uBox) - uBox * 0.5;
    vec4 world = modelMatrix * vec4(p, 1.0);
    vec4 mv = viewMatrix * world;
    gl_Position = projectionMatrix * mv;
    gl_PointSize = uScale * (1.4 + aSeed.w * 2.6) / max(0.35, -mv.z);
    float lamp = exp(-5.5 * dot(world.xyz - vec3(-0.5, 0.3, 0.1), world.xyz - vec3(-0.5, 0.3, 0.1))) * uLamp;
    vColor = mix(vec3(0.35, 0.75, 0.75), vec3(1.0, 0.78, 0.5), clamp(lamp * 2.0, 0.0, 1.0));
    float glint = 0.55 + 0.45 * sin(uTime * (0.4 + aSeed.w) + aSeed.y * 50.0);
    vAlpha = (0.10 + lamp * 0.75) * glint * smoothstep(0.25, 0.7, -mv.z);
  }
`

const DUST_FRAG = /* glsl */ `
  varying vec3 vColor;
  varying float vAlpha;
  void main() {
    float d = length(gl_PointCoord - 0.5);
    gl_FragColor = vec4(vColor, smoothstep(0.5, 0.0, d) * vAlpha);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`

function Dust({ lampOn }: { lampOn: boolean }) {
  const material = useRef<THREE.ShaderMaterial>(null)
  const height = useThree((s) => s.size.height)
  const dpr = useThree((s) => s.viewport.dpr)
  const geometry = useMemo(() => {
    const random = seededRandom(0x9e3779b9)
    const g = new THREE.BufferGeometry()
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(DUST_COUNT * 3), 3))
    g.setAttribute('aSeed', new THREE.BufferAttribute(Float32Array.from({ length: DUST_COUNT * 4 }, random), 4))
    return g
  }, [])
  const uniforms = useMemo(() => ({ uTime: { value: 0 }, uBox: { value: DUST_BOX }, uScale: { value: 1 }, uLamp: { value: 1 } }), [])
  // The dust is put away on the way out of the door; a shape handed over as a prop is not freed with its points
  useEffect(() => () => geometry.dispose(), [geometry])

  useFrame(({ clock }, delta) => {
    if (!material.current) return
    const u = material.current.uniforms
    u.uTime.value = clock.getElapsedTime()
    u.uScale.value = (dpr * height) / 800
    u.uLamp.value = THREE.MathUtils.damp(u.uLamp.value, lampOn ? 1 : 0, 5, delta)
  })

  return (
    <points geometry={geometry} position={[0, 0.55, 0.6]} frustumCulled={false} raycast={() => null}>
      <shaderMaterial ref={material} vertexShader={DUST_VERT} fragmentShader={DUST_FRAG} uniforms={uniforms} transparent depthWrite={false} blending={THREE.AdditiveBlending} />
    </points>
  )
}

/** Air in the room */
export default function AmbientEffects({ enabled, showDust = true, lampOn = true }: AmbientEffectsProps) {
  if (!enabled || !showDust) return null
  return <Dust lampOn={lampOn} />
}

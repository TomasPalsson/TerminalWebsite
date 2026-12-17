'use client'

import React, { useMemo, useRef } from 'react'
import { useFrame, type ThreeEvent } from '@react-three/fiber'
import * as THREE from 'three'
import { screenScroll } from './screenScroll'
import { sceneStore } from './sceneStore'

const CENTER: [number, number, number] = [0, 0.411, 0.2395]
const SIZE: [number, number] = [0.4, 0.332]
const BULGE = 0.016

const VERT = /* glsl */ `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`

/**
 * Picture tube: barrel-curved raster, colour misconvergence toward the edges, scanlines and an aperture
 * mask that fade out before they can alias, a slow hum bar, and a power switch that collapses the picture
 * to a line and then a dot.
 */
const FRAG = /* glsl */ `
  uniform sampler2D uMap;
  uniform float uTime;
  uniform float uPower;
  uniform float uEffects;
  varying vec2 vUv;

  vec2 barrel(vec2 uv) {
    vec2 c = uv * 2.0 - 1.0;
    c *= 1.0 + 0.045 * dot(c.yx, c.yx) * vec2(0.7, 1.0);
    return c * 0.5 + 0.5;
  }

  vec3 tube(vec2 uv, vec2 centre) {
    vec2 spread = centre * 0.0006 * uEffects;
    return vec3(texture2D(uMap, uv + spread).r, texture2D(uMap, uv).g, texture2D(uMap, uv - spread).b);
  }

  void main() {
    vec2 uv = barrel(vUv);
    vec2 c = uv * 2.0 - 1.0;
    // Power: the picture opens from a dot, to a line, to the full raster
    float open = smoothstep(0.35, 1.0, uPower);
    float wide = smoothstep(0.0, 0.45, uPower);
    vec2 scaled = vec2(c.x / max(0.004, wide), c.y / max(0.006, open)) * 0.5 + 0.5;
    float inside = step(0.0, scaled.x) * step(scaled.x, 1.0) * step(0.0, scaled.y) * step(scaled.y, 1.0);

    vec3 col = tube(scaled, c) * inside;
    float lines = 384.0;
    float visible = 1.0 - smoothstep(0.25, 0.6, fwidth(uv.y) * lines);
    col *= 1.0 - 0.16 * visible * uEffects * (0.5 + 0.5 * cos(uv.y * lines * 6.28318));
    float triads = 420.0;
    float maskVisible = 1.0 - smoothstep(0.15, 0.4, fwidth(uv.x) * triads);
    vec3 mask = 0.9 + 0.1 * cos(6.28318 * (uv.x * triads + vec3(0.0, 0.333, 0.667)));
    col *= mix(vec3(1.0), mask * 1.1, maskVisible * uEffects);
    float hum = exp(-49.0 * (fract(uv.y + uTime * 0.07) - 0.5) * (fract(uv.y + uTime * 0.07) - 0.5));
    col *= 1.0 + 0.10 * hum * uEffects;
    col *= 1.0 + 0.018 * sin(uTime * 47.0) * uEffects;
    // The beam overdrives while the picture is collapsed
    col += vec3(0.75, 1.0, 0.85) * inside * (1.0 - open) * smoothstep(0.02, 0.12, uPower) * 1.6;

    vec2 edge = smoothstep(vec2(1.0), vec2(0.93), abs(c));
    col *= edge.x * edge.y;
    col = col * 2.1 + vec3(0.004, 0.006, 0.005);
    gl_FragColor = vec4(col, 1.0);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`

/** Plane pushed outward in the middle like the face of a tube */
function tubeGeometry() {
  const geometry = new THREE.PlaneGeometry(SIZE[0], SIZE[1], 32, 24)
  const position = geometry.attributes.position as THREE.BufferAttribute
  for (let i = 0; i < position.count; i++) {
    const x = position.getX(i) / (SIZE[0] / 2)
    const y = position.getY(i) / (SIZE[1] / 2)
    position.setZ(i, BULGE * (1 - x * x) * (1 - y * y))
  }
  geometry.computeVertexNormals()
  return geometry
}

const leanIn = (e: ThreeEvent<MouseEvent>) => {
  e.stopPropagation()
  // The end of a drag is not a click
  if (e.delta < 5 && !sceneStore.getState().walk) sceneStore.setCamera('close')
}
const onOver = () => {
  screenScroll.hovered = true
  document.body.style.cursor = 'text'
}
const onOut = () => {
  screenScroll.hovered = false
  document.body.style.cursor = ''
}

/** The CRT face: emissive raster with a pane of reflective glass over it */
export default function CrtScreen({ texture, power, effects }: { texture: THREE.Texture; power: boolean; effects: boolean }) {
  const material = useRef<THREE.ShaderMaterial>(null)
  const geometry = useMemo(() => tubeGeometry(), [])
  const uniforms = useMemo(
    () => ({ uMap: { value: texture }, uTime: { value: 0 }, uPower: { value: 0 }, uEffects: { value: 1 } }),
    [texture]
  )

  useFrame(({ clock }, delta) => {
    if (!material.current) return
    const u = material.current.uniforms
    u.uTime.value = clock.getElapsedTime()
    u.uPower.value = THREE.MathUtils.damp(u.uPower.value, power ? 1.02 : -0.02, power ? 5 : 8, delta)
    u.uEffects.value = effects ? 1 : 0
  })

  return (
    <group position={CENTER}>
      <mesh name="PC_M_Screen_0" geometry={geometry} onClick={leanIn} onPointerOver={onOver} onPointerOut={onOut}>
        <shaderMaterial ref={material} vertexShader={VERT} fragmentShader={FRAG} uniforms={uniforms} />
      </mesh>
      <mesh geometry={geometry} position={[0, 0, 0.002]}>
        <meshStandardMaterial color="#000000" roughness={0.3} envMapIntensity={0.6} transparent blending={THREE.AdditiveBlending} depthWrite={false} />
      </mesh>
    </group>
  )
}

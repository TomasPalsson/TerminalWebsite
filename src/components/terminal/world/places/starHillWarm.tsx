'use client'

import React, { useEffect, useMemo } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import { seededRandom } from '../../random'
import { worldUniforms } from '../worldUniforms'
import type { V3 } from './starHillGeo'
import { seconds, sky } from './starHillState'

const VERT = /* glsl */ `
  uniform float uTime, uScale, uPour;
  attribute float aKind, aPhase, aSize;
  varying float vAlpha;
  varying float vKind;
  void main() {
    vec3 p = position;
    float alpha = 1.0;
    float size = aSize;
    if (aKind < 0.5) {
      // A flame: wavers and flickers
      float f = 0.8 + 0.2 * sin(uTime * 11.0 + aPhase) * sin(uTime * 4.7 + aPhase * 2.0);
      p.x += sin(uTime * 7.0 + aPhase) * 0.004;
      alpha = f;
      size *= f;
    } else if (aKind > 1.5) {
      // The halo round a flame, seen from far off; it breathes a little
      alpha = 0.3 + 0.08 * sin(uTime * 2.3 + aPhase * 3.0) + 0.05 * sin(uTime * 7.1 + aPhase);
    } else {
      // Steam: rises, spreads, thins; much more for a while after pouring
      float age = fract(uTime * 0.28 + aPhase);
      float steam = 0.3 + 0.7 * exp(-uPour / 14.0);
      p.y += age * 0.3;
      p.x += sin(age * 6.0 + aPhase * 9.0) * 0.025 * age;
      p.z += cos(age * 5.0 + aPhase * 7.0) * 0.02 * age;
      alpha = sin(age * 3.14159) * (1.0 - age) * steam * 0.5;
      size *= 0.5 + age * 2.2;
    }
    vAlpha = alpha;
    vKind = aKind;
    vec4 mv = modelViewMatrix * vec4(p, 1.0);
    gl_Position = projectionMatrix * mv;
    gl_PointSize = clamp(size * uScale / max(-mv.z, 0.2), 1.0, 260.0);
  }
`

const FRAG = /* glsl */ `
  varying float vAlpha;
  varying float vKind;
  void main() {
    float r = length(gl_PointCoord - 0.5) * 2.0;
    if (r > 1.0) discard;
    vec3 colour;
    float shape;
    if (vKind < 0.5) {
      shape = exp(-r * r * 5.0);
      colour = mix(vec3(1.0, 0.5, 0.16), vec3(1.0, 0.9, 0.6), exp(-r * r * 14.0)) * 2.6;
    } else if (vKind > 1.5) {
      shape = exp(-r * r * 4.0);
      colour = vec3(1.0, 0.5, 0.18) * 0.85;
    } else {
      shape = exp(-r * r * 3.0);
      colour = vec3(0.78, 0.76, 0.74) * 0.5;
    }
    gl_FragColor = vec4(colour * shape * vAlpha, 1.0);
  }
`

function setUniforms(material: THREE.ShaderMaterial, scale: number, pour: number) {
  material.uniforms.uScale.value = scale
  material.uniforms.uPour.value = pour
}

/** The few things that glow or drift: lantern flames, and steam from the mugs */
export function Warmth({ flames, mugs }: { flames: V3[]; mugs: V3[] }) {
  const { geometry, material } = useMemo(() => {
    const random = seededRandom(17)
    const rows: { at: V3; kind: number; size: number; phase: number }[] = []
    flames.forEach((at, i) => {
      rows.push({ at, kind: 0, size: 0.095, phase: i * 2.1 })
      rows.push({ at: [at[0], at[1] + 0.012, at[2]], kind: 0, size: 0.04, phase: i * 2.1 + 1 })
      rows.push({ at, kind: 2, size: 1.1, phase: i * 1.7 })
    })
    mugs.forEach((at) => {
      for (let i = 0; i < 7; i++) rows.push({ at: [at[0] + (random() - 0.5) * 0.02, at[1], at[2] + (random() - 0.5) * 0.02], kind: 1, size: 0.07, phase: i / 7 + random() * 0.05 })
    })
    const g = new THREE.BufferGeometry()
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(rows.flatMap((r) => r.at)), 3))
    g.setAttribute('aKind', new THREE.BufferAttribute(new Float32Array(rows.map((r) => r.kind)), 1))
    g.setAttribute('aSize', new THREE.BufferAttribute(new Float32Array(rows.map((r) => r.size)), 1))
    g.setAttribute('aPhase', new THREE.BufferAttribute(new Float32Array(rows.map((r) => r.phase)), 1))
    g.boundingSphere = new THREE.Sphere(new THREE.Vector3(...flames[0]), 8)
    const uniforms = { uTime: worldUniforms.uTime, uScale: { value: 600 }, uPour: { value: 999 } }
    const m = new THREE.ShaderMaterial({ uniforms, vertexShader: VERT, fragmentShader: FRAG, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false })
    return { geometry: g, material: m }
  }, [flames, mugs])
  useEffect(
    () => () => {
      geometry.dispose()
      material.dispose()
    },
    [geometry, material]
  )
  useFrame(({ camera, size }) => {
    const fov = ((camera as THREE.PerspectiveCamera).fov * Math.PI) / 180
    setUniforms(material, size.height / (2 * Math.tan(fov / 2)), seconds() - sky.pouredAt)
  })
  return <points geometry={geometry} material={material} frustumCulled={false} raycast={() => null} />
}

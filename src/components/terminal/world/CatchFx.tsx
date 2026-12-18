'use client'

import React, { useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import { SPARKS, SPARK_EVERY, SPARK_LIFE, catchFx, ringAt, type Ring } from './catchFx'
import { LIGHT_GLSL } from './wispLook'

const RING_VERT = /* glsl */ `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    // Faces the eye square on, whichever way it looks
    vec4 middle = modelViewMatrix * vec4(0.0, 0.0, 0.0, 1.0);
    float size = length(modelMatrix[0].xyz);
    gl_Position = projectionMatrix * (middle + vec4(position.xy * size, 0.0, 0.0));
  }
`
/** A thin ring in the light's two colours, turning as the light's own heart does */
const RING_FRAG = /* glsl */ `
  uniform float uLevel;
  uniform float uTime;
  varying vec2 vUv;
  ${LIGHT_GLSL}
  void main() {
    // The plane is twice the ring's radius across, in units of that radius
    vec2 q = (vUv - 0.5) * 2.0;
    float r = length(q);
    float line = exp(-pow((r - 0.9) / 0.018, 2.0)) + 0.15 * exp(-pow((r - 0.87) / 0.06, 2.0));
    float arm = sin(2.0 * atan(q.y, q.x) + uTime * 1.6);
    vec3 col = mix(LIGHT_GREEN, LIGHT_VIOLET, 0.5 + 0.5 * arm);
    gl_FragColor = vec4(col * line * uLevel * 1.6, 1.0);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`

const SPARK_VERT = /* glsl */ `
  attribute float aBorn;
  uniform float uNow;
  varying float vLevel;
  varying float vTone;
  void main() {
    float age = uNow - aBorn;
    vLevel = age < 0.0 || age > ${SPARK_LIFE.toFixed(2)} ? 0.0 : min(1.0, age / 0.08) * pow(1.0 - age / ${SPARK_LIFE.toFixed(2)}, 1.5);
    vTone = mod(float(gl_VertexID), 2.0);
    // Sparks sink a little as they fade, the way embers of the aurora would
    vec4 view = modelViewMatrix * vec4(position - vec3(0.0, age * 0.35, 0.0), 1.0);
    gl_Position = projectionMatrix * view;
    gl_PointSize = vLevel > 0.0 ? clamp(130.0 / -view.z, 2.0, 18.0) : 0.0;
  }
`
const SPARK_FRAG = /* glsl */ `
  varying float vLevel;
  varying float vTone;
  ${LIGHT_GLSL}
  void main() {
    float d = length(gl_PointCoord - 0.5) * 2.0;
    float spot = exp(-d * d * 4.0);
    gl_FragColor = vec4(mix(LIGHT_GREEN, LIGHT_VIOLET, vTone) * spot * vLevel * 1.8, 1.0);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`

const PLANE = new THREE.PlaneGeometry(2, 2)
const additive = { transparent: true, depthWrite: false, blending: THREE.AdditiveBlending } as const
/** The ring is a mark on the screen, round the catch: nothing stands in front of it */
const overAll = { ...additive, depthTest: false } as const

/** The ring that opens where a light is caught */
function CatchRing() {
  const mesh = useRef<THREE.Mesh>(null)
  const ring = useMemo<Ring>(() => ({ radius: 0, level: 0 }), [])
  const material = useMemo(() => new THREE.ShaderMaterial({ vertexShader: RING_VERT, fragmentShader: RING_FRAG, uniforms: { uLevel: { value: 0 }, uTime: { value: 0 } }, ...overAll }), [])
  useFrame(({ clock, camera }) => {
    if (!mesh.current) return
    const { x, y, z } = camera.position
    ringAt(clock.elapsedTime - catchFx.at, Math.hypot(catchFx.x - x, catchFx.y - y, catchFx.z - z), ring)
    mesh.current.visible = ring.level > 0.003
    if (!mesh.current.visible) return
    mesh.current.position.set(catchFx.x, catchFx.y, catchFx.z)
    mesh.current.scale.setScalar(ring.radius / 0.9)
    const { uniforms } = mesh.current.material as THREE.ShaderMaterial
    uniforms.uLevel.value = ring.level
    uniforms.uTime.value = clock.elapsedTime
  })
  return <mesh ref={mesh} geometry={PLANE} material={material} frustumCulled={false} raycast={() => null} renderOrder={3} />
}

/** The trail of sparks a light leaves on its way home: one shed every so often where it is, each fading on its own */
function CatchTrail() {
  const shed = useRef({ next: 0, slot: 0, live: 0 })
  const { geometry, material } = useMemo(() => {
    const g = new THREE.BufferGeometry()
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(SPARKS * 3), 3))
    g.setAttribute('aBorn', new THREE.BufferAttribute(new Float32Array(SPARKS).fill(-1e4), 1))
    const m = new THREE.ShaderMaterial({ vertexShader: SPARK_VERT, fragmentShader: SPARK_FRAG, uniforms: { uNow: { value: 0 } }, ...additive })
    return { geometry: g, material: m }
  }, [])
  const points = useRef<THREE.Points>(null)
  useFrame(({ clock }) => {
    const now = clock.elapsedTime
    const s = shed.current
    const trail = points.current
    if (!trail) return
    ;(trail.material as THREE.ShaderMaterial).uniforms.uNow.value = now
    if (catchFx.flying) s.live = now + SPARK_LIFE
    trail.visible = now < s.live
    if (!catchFx.flying || now < s.next) return
    s.next = now + SPARK_EVERY
    const position = trail.geometry.getAttribute('position') as THREE.BufferAttribute
    const born = trail.geometry.getAttribute('aBorn') as THREE.BufferAttribute
    // A little scatter, so the trail is a stream of sparks and not a line
    const r = 0.25
    position.setXYZ(s.slot, catchFx.fx + (Math.random() - 0.5) * r, catchFx.fy + (Math.random() - 0.5) * r, catchFx.fz + (Math.random() - 0.5) * r)
    born.setX(s.slot, now)
    position.needsUpdate = true
    born.needsUpdate = true
    s.slot = (s.slot + 1) % SPARKS
  })
  return <points ref={points} geometry={geometry} material={material} frustumCulled={false} raycast={() => null} renderOrder={3} />
}

/** What a catch leaves in the air: a ring where it was, and sparks behind it all the way home */
export function CatchFx() {
  return (
    <>
      <CatchRing />
      <CatchTrail />
    </>
  )
}

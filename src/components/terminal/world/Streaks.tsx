'use client'

import React, { useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import { WIDE_NOISE } from '../skyShaders'
import { useSceneStore } from '../sceneStore'
import { CLOUD_COVER } from './sky'
import { FLOOR, blankStreak, skyEvents, streaksFor, type Streak } from './skyStreaks'
import { SKY_TIER } from './skyLife'
import { skyNow } from './skyStep'
import { worldUniforms } from './worldUniforms'

/** Widths of empty room round a streak, for its glow */
const ROOM = 4

/** A streak is a strip laid on the sky from its tail to its head, as far away as the stars: cloud dims it, land hides it */
const VERT = /* glsl */ `
  attribute vec3 aTail, aHead, aLook;
  uniform float uTime, uThrift;
  uniform vec4 uWeather;
  varying vec2 vAt;
  varying vec3 vLook;
  ${WIDE_NOISE}
  ${CLOUD_COVER}
  void main() {
    vec3 axis = aHead - aTail;
    float len = length(axis);
    axis = len > 1e-6 ? axis / len : vec3(1.0, 0.0, 0.0);
    float span = len / aLook.y;
    // Measured in widths: x from the tail along to the head, y across
    vAt = vec2(uv.x * (span + 2.0 * ${ROOM.toFixed(1)}) - ${ROOM.toFixed(1)}, (uv.y * 2.0 - 1.0) * ${ROOM.toFixed(1)});
    vec3 mid = normalize(aTail + axis * vAt.x * aLook.y);
    vec3 dir = normalize(mid + normalize(cross(mid, axis)) * vAt.y * aLook.y);
    float seen = smoothstep(${(FLOOR - 0.05).toFixed(2)}, ${(FLOOR + 0.07).toFixed(2)}, asin(mid.y)) * (1.0 - 0.85 * cloudCover(aHead));
    vLook = vec3(aLook.x * seen, span, aLook.z);
    gl_Position = (projectionMatrix * mat4(mat3(viewMatrix)) * vec4(dir, 1.0)).xyww;
  }
`

const FRAG = /* glsl */ `
  uniform float uTime;
  varying vec2 vAt;
  varying vec3 vLook;
  void main() {
    float span = vLook.y;
    float kind = vLook.z;
    float r = length(vec2(vAt.x - clamp(vAt.x, 0.0, span), vAt.y));
    // 0 at the tail, 1 at the head
    float k = clamp(vAt.x / max(span, 0.001), 0.0, 1.0);
    vec2 fromHead = vec2(vAt.x - span, vAt.y);
    float line = smoothstep(1.0, 0.0, r);
    vec3 col;
    if (kind < 0.5) {
      col = mix(vec3(0.55, 1.0, 0.8), vec3(0.92, 1.0, 0.97), k) * line * k * k * 3.2;
    } else if (kind < 1.5) {
      // A fireball: a burning head with a glow about it, on a tail that cools from green to orange
      float head = exp(-dot(fromHead, fromHead) * 1.3) * 3.0 + exp(-dot(fromHead, fromHead) * 0.22) * 0.4;
      col = mix(vec3(1.0, 0.55, 0.25), vec3(0.7, 1.0, 0.85), k) * line * k * 1.6 + vec3(0.85, 1.0, 0.92) * head;
    } else if (kind < 2.5) {
      // The train it leaves: a faint green thread that the winds up there bend, thinning from both ends
      float bend = sin(vAt.x * 0.21 + uTime * 0.5) * 0.9 + sin(vAt.x * 0.57 - uTime * 0.8) * 0.4;
      float thread = exp(-(vAt.y - bend * 0.5) * (vAt.y - bend * 0.5) * 1.1);
      col = vec3(0.30, 0.90, 0.50) * thread * smoothstep(0.0, 6.0, vAt.x) * (0.4 + 0.6 * k);
    } else {
      col = vec3(1.0, 0.94, 0.84) * exp(-r * r * 2.4) * 1.8;
    }
    gl_FragColor = vec4(col * vLook.x, 1.0);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`

function streakMesh(count: number) {
  const geometry = new THREE.InstancedBufferGeometry().copy(new THREE.PlaneGeometry(1, 1) as unknown as THREE.InstancedBufferGeometry)
  for (const name of ['aTail', 'aHead', 'aLook']) geometry.setAttribute(name, new THREE.InstancedBufferAttribute(new Float32Array(count * 3), 3).setUsage(THREE.DynamicDrawUsage))
  geometry.instanceCount = 0
  const { uTime, uThrift, uWeather } = worldUniforms
  const material = new THREE.ShaderMaterial({ vertexShader: VERT, fragmentShader: FRAG, uniforms: { uTime, uThrift, uWeather }, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide })
  return { geometry, material, pool: Array.from({ length: count }, blankStreak) }
}

/** Writes the first `n` streaks into the strips */
function show(geometry: THREE.InstancedBufferGeometry, pool: Streak[], n: number) {
  const { aTail, aHead, aLook } = geometry.attributes
  for (let i = 0; i < n; i++) {
    const s = pool[i]
    aTail.setXYZ(i, s.tail[0], s.tail[1], s.tail[2])
    aHead.setXYZ(i, s.head[0], s.head[1], s.head[2])
    aLook.setXYZ(i, s.glow, s.width, s.kind)
  }
  aTail.needsUpdate = aHead.needsUpdate = aLook.needsUpdate = true
  geometry.instanceCount = n
}

/**
 * Shooting stars, the fireball and the satellite (skyStreaks.ts): a handful of strips in one draw call, and nothing
 * at all where the quality affords no shooting stars.
 */
export function Streaks() {
  const slots = SKY_TIER[useSceneStore((s) => s.quality)].meteors
  const { geometry, material, pool } = useMemo(() => streakMesh(streaksFor(slots)), [slots])
  const mesh = useRef<THREE.Mesh>(null)
  useFrame(() => {
    if (!mesh.current) return
    const n = skyEvents(skyNow.t, slots, worldUniforms.uStorm.value > 0.5, pool)
    mesh.current.visible = n > 0
    if (n > 0) show(mesh.current.geometry as THREE.InstancedBufferGeometry, pool, n)
  })
  if (slots === 0) return null
  return <mesh ref={mesh} geometry={geometry} material={material} frustumCulled={false} visible={false} renderOrder={-9} raycast={() => null} />
}

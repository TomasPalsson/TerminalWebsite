'use client'

import React, { useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import { WIDE_NOISE } from '../skyShaders'
import { MARKS, iceMarks } from './iceCrack'
import { ICE } from './Lake'
import { levelOf } from './terrain'
import { LIGHT_GLSL } from './wispLook'
import { worldUniforms } from './worldUniforms'

/** How far round the light the cracks are drawn, metres (half the side of the patch) */
const PATCH = 3.5
/** How many shards fly up when the ice breaks, and how long they are in the air at most, seconds */
const SHARDS = 7
const FLIGHT = 1.6

const VERT = /* glsl */ `
  varying vec2 vAt;
  void main() {
    vAt = position.xz;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`
/**
 * Over the frozen-in light: its glow under the ice, turning as a light does; cracks that run out from every blow
 * like a star, one of them back to the light, lit from below near it; and once it breaks, a hole of black water.
 */
const FRAG = /* glsl */ `
  uniform vec3 uHits[${MARKS}];
  uniform float uCount;
  uniform float uTime;
  uniform float uBroke;
  uniform float uGlow;
  varying vec2 vAt;
  ${WIDE_NOISE}
  ${LIGHT_GLSL}

  /** A hairline, off metres from a crack w metres wide, drawn without stairs */
  float hair(float off, float w) {
    return 1.0 - smoothstep(w, w + fwidth(off) * 1.2 + 1e-4, off);
  }

  /** Nearness to the star of cracks a blow at h made, grown for age seconds: 1 on a crack */
  float star(vec2 p, vec2 h, float age, float seed) {
    float reach = (1.3 + 0.35 * seed) * (1.0 - exp(-age * 7.0));
    vec2 d = p - h;
    float r = length(d);
    float angle = atan(d.y, d.x);
    float a = angle / 6.2832 * 7.0;
    float cell = floor(a + 0.5);
    float ray = (cell + (hash21(vec2(cell, seed)) - 0.5) * 0.55) / 7.0 * 6.2832;
    ray += (noise(vec2(r * 2.5, cell + seed * 13.0)) - 0.5) * 0.35;
    float len = reach * (0.45 + 0.65 * hash21(vec2(cell + 3.0, seed)));
    // Each ray thins out towards its end
    float taper = 1.0 - 0.7 * clamp(r / max(len, 0.01), 0.0, 1.0);
    float on = hair(abs(sin(angle - ray)) * r, 0.006 * taper) * step(0.0, cos(angle - ray)) * step(r, len);
    // Now and then a short arc where the ice sagged round the blow
    float arc = hair(abs(r - reach * 0.4), 0.003) * step(0.8, hash21(vec2(cell, seed + 7.0)));
    // And the crack that runs back to the light
    vec2 line = -h;
    float k = clamp(dot(d, line) / max(dot(line, line), 1e-4), 0.0, min(1.0, age * 3.0));
    float home = hair(length(d - line * k) + (noise(p * 6.0 + seed) - 0.5) * 0.03, 0.007);
    return max(max(on, arc * 0.6), home);
  }

  void main() {
    vec2 p = vAt;
    float r = length(p);
    float lines = 0.0;
    for (int i = 0; i < ${MARKS}; i++) {
      if (float(i) < uCount) lines = max(lines, star(p, uHits[i].xy, uTime - uHits[i].z, float(i) + 1.0));
    }
    // The light under the ice: a blur of its turning colours, brighter with every crack, gone once it is home
    vec3 glow = pinwheel(p * 0.4, uTime) * (0.55 + 0.25 * uCount) * uGlow;
    vec3 crack = mix(vec3(0.62, 0.8, 0.9), LIGHT_GREEN * 1.4, exp(-r * 1.6) * uGlow);
    // Broken: a ragged hole of black water, its edge white where the ice snapped
    float broke = smoothstep(0.0, 0.25, uTime - uBroke);
    // The hole is a polygon of broken plates: seven corners at their own distances, straight edges between
    float turn = atan(p.y, p.x) / 6.2832 * 7.0;
    float corner = floor(turn);
    float edge = mix(0.36 + 0.14 * hash21(vec2(corner, 5.0)), 0.36 + 0.14 * hash21(vec2(mod(corner + 1.0, 7.0), 5.0)), fract(turn));
    float hole = (1.0 - smoothstep(edge - fwidth(r) - 0.004, edge, r)) * broke;
    float rim = hair(abs(r - edge), 0.012) * broke;
    vec3 col = glow + crack * lines * 0.85 + vec3(0.7, 0.85, 0.95) * rim * 0.9;
    float alpha = clamp(max(max(lines * 0.9, rim), max(hole, dot(glow, vec3(0.6)))), 0.0, 1.0);
    col = mix(col, vec3(0.008, 0.03, 0.04) + glow * 0.6, hole);
    gl_FragColor = vec4(col / max(alpha, 0.001), alpha);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`

const SHARD = new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(-0.09, 0, -0.05), new THREE.Vector3(0.1, 0, -0.03), new THREE.Vector3(0, 0, 0.13)])
SHARD.computeVertexNormals()
const POSE = new THREE.Object3D()

/** Shards of the broken ice: thrown up out of the hole, tumbling, and left lying where they fall */
function Shards({ x, z, y }: { x: number; z: number; y: number }) {
  const mesh = useRef<THREE.InstancedMesh>(null)
  const material = useMemo(() => new THREE.MeshStandardMaterial({ color: '#cfe6f0', roughness: 0.15, metalness: 0.1, emissive: '#2a5a4a', emissiveIntensity: 0.25, side: THREE.DoubleSide, transparent: true, opacity: 0.85 }), [])
  useFrame(() => {
    if (!mesh.current) return
    const since = worldUniforms.uTime.value - iceMarks.broke
    mesh.current.visible = since >= 0 && since < 600
    if (!mesh.current.visible || since > FLIGHT + 0.1) return
    for (let i = 0; i < SHARDS; i++) {
      const a = (i / SHARDS) * Math.PI * 2 + i * 0.7
      const v = 2.4 + 0.5 * (i % 2)
      // Up, out over the ice, and down: then it lies flat where it fell
      const land = v / 4.9
      const t = Math.min(since, land)
      const out = 0.5 + (0.7 + 0.2 * (i % 3)) * t
      POSE.position.set(x + Math.cos(a) * out, y + Math.max(0, v * t - 4.9 * t * t) + 0.01, z + Math.sin(a) * out)
      if (since < land) POSE.rotation.set(t * (5 + i), a, t * (3 + (i % 3)))
      else POSE.rotation.set(0, a + i, 0)
      POSE.scale.setScalar(0.8 + 0.25 * (i % 3))
      POSE.updateMatrix()
      mesh.current.setMatrixAt(i, POSE.matrix)
    }
    mesh.current.instanceMatrix.needsUpdate = true
  })
  return <instancedMesh ref={mesh} args={[SHARD, material, SHARDS]} frustumCulled={false} raycast={() => null} />
}

/**
 * The cracks in the lake's ice over the light frozen in under it, at `x`, `z`; `home`: it has flown. Its glow under
 * the ice shows within `reveal` metres, as a light in the open does.
 */
export function IceCracks({ x, z, reveal, home }: { x: number; z: number; reveal: number; home: boolean }) {
  const y = levelOf('lake') + ICE + 0.004
  const geometry = useMemo(() => new THREE.PlaneGeometry(PATCH * 2, PATCH * 2).rotateX(-Math.PI / 2), [])
  const material = useMemo(
    () =>
      new THREE.ShaderMaterial({
        vertexShader: VERT,
        fragmentShader: FRAG,
        uniforms: { uHits: { value: [0, 1, 2].map(() => new THREE.Vector3()) }, uCount: { value: 0 }, uTime: worldUniforms.uTime, uBroke: { value: 1e4 }, uGlow: { value: 0 } },
        transparent: true,
        depthWrite: false,
      }),
    []
  )
  const patch = useRef<THREE.Mesh>(null)
  useFrame(({ camera }, delta) => {
    if (!patch.current) return
    const u = (patch.current.material as THREE.ShaderMaterial).uniforms
    const far = Math.hypot(camera.position.x - x, camera.position.z - z)
    const near = 1 - THREE.MathUtils.smoothstep(far, reveal * 0.6, reveal * 1.3)
    for (let i = 0; i < MARKS; i++) (u.uHits.value[i] as THREE.Vector3).set(iceMarks.x[i], iceMarks.z[i], iceMarks.at[i])
    u.uCount.value = iceMarks.count
    u.uBroke.value = iceMarks.count >= MARKS ? iceMarks.broke : 1e4
    u.uGlow.value = THREE.MathUtils.damp(u.uGlow.value, home ? 0 : near, 2, delta)
    patch.current.visible = iceMarks.count > 0 || u.uGlow.value > 0.01
  })
  return (
    <group position={[x, 0, z]}>
      <mesh ref={patch} geometry={geometry} material={material} position-y={y} raycast={() => null} renderOrder={2} />
      <Shards x={0} z={0} y={y} />
    </group>
  )
}

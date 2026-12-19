'use client'

import React, { useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import { BLAST_CAP, SHARD_CAP, beams, fires, rings, spheres, stepFx } from './fxPool'
import { slowmo } from './feel'
import { swarmClock } from './swarmMaterial'
import { ZAP_VERTS, writeBlasts, writeShards, writeZaps } from './fxWrite'

export { spawnFx } from './fxPool'

const glowing = { blending: THREE.AdditiveBlending, transparent: true, depthWrite: false, toneMapped: false, fog: false, side: THREE.DoubleSide } as const

const NOISE = `
float h3(vec3 p) { return fract(sin(dot(p, vec3(127.1, 311.7, 74.7))) * 43758.5453); }
float vn(vec3 p) {
  vec3 i = floor(p); vec3 f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(mix(h3(i), h3(i + vec3(1, 0, 0)), f.x), mix(h3(i + vec3(0, 1, 0)), h3(i + vec3(1, 1, 0)), f.x), f.y),
             mix(mix(h3(i + vec3(0, 0, 1)), h3(i + vec3(1, 0, 1)), f.x), mix(h3(i + vec3(0, 1, 1)), h3(i + vec3(1, 1, 1)), f.x), f.y), f.z);
}
float fbm(vec3 p) { return vn(p) * 0.5 + vn(p * 2.1) * 0.3 + vn(p * 4.3) * 0.2; }
`

/** A ball of fire: noise rolls up its surface, the rim is dim and the middle hot. The per-instance colour carries the fade. */
const FIRE = {
  vertex: `
    varying vec3 vP; varying vec3 vN; varying vec3 vC; varying float vSeed;
    void main() {
      vP = position;
      vN = normalize(normalMatrix * mat3(instanceMatrix) * normal);
      vC = instanceColor;
      vSeed = instanceMatrix[3].x * 0.37 + instanceMatrix[3].z * 0.71;
      gl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4(position, 1.0);
    }`,
  fragment: `
    uniform float uTime; varying vec3 vP; varying vec3 vN; varying vec3 vC; varying float vSeed;
    ${NOISE}
    void main() {
      float n = fbm(vP * 2.4 + vec3(0.0, -uTime * 2.5, vSeed));
      float face = abs(normalize(vN).z);
      float body = smoothstep(0.22, 0.6, n + face * 0.35);
      vec3 hot = vC * (0.35 + 1.5 * n) + vec3(0.7) * smoothstep(0.55, 0.85, n) * dot(vC, vec3(0.33));
      gl_FragColor = vec4(hot * body * (0.5 + 0.8 * face) * 0.6, 1.0);
    }`,
}

/** A column of light with two bright strands wound up it; the per-instance colour carries the fade */
const COLUMN = {
  vertex: `
    varying vec2 vUv; varying vec3 vC;
    void main() {
      vUv = uv; vC = instanceColor;
      gl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4(position, 1.0);
    }`,
  fragment: `
    uniform float uTime; varying vec2 vUv; varying vec3 vC;
    void main() {
      float a = 0.5 + 0.5 * sin(vUv.x * 12.566 + vUv.y * 16.0 - uTime * 7.0);
      float b = 0.5 + 0.5 * sin(vUv.x * 12.566 - vUv.y * 9.0 + uTime * 5.0);
      float strands = smoothstep(0.6, 0.97, max(a, b));
      // pow(0, y) is NaN on some GPUs (Metal via ANGLE), and bloom spreads one NaN pixel into a black frame
      float rise = pow(max(vUv.y, 1e-4), 0.7);
      gl_FragColor = vec4(vC * (0.18 + 1.6 * strands) * rise, 1.0);
    }`,
}

const shaderMaterial = (src: { vertex: string; fragment: string }, uTime: { value: number }) =>
  new THREE.ShaderMaterial({ uniforms: { uTime }, vertexShader: src.vertex, fragmentShader: src.fragment, blending: THREE.AdditiveBlending, transparent: true, depthWrite: false, side: THREE.DoubleSide, fog: false })

/** An instanced mesh whose every copy has its own colour; shape and material come as children */
function Pool({ cap, meshRef, children }: { cap: number; meshRef: React.RefObject<THREE.InstancedMesh | null>; children: React.ReactNode }) {
  const colors = useMemo(() => new Float32Array(cap * 3), [cap])
  return (
    <instancedMesh ref={meshRef} args={[undefined, undefined, cap]} frustumCulled={false}>
      <instancedBufferAttribute attach="instanceColor" args={[colors, 3]} />
      {children}
    </instancedMesh>
  )
}

/** Shards, shockwaves, light columns and lightning: seven draw calls however much is going on */
export function Effects() {
  const shardMesh = useRef<THREE.InstancedMesh>(null)
  const ringMesh = useRef<THREE.InstancedMesh>(null)
  const sphereMesh = useRef<THREE.InstancedMesh>(null)
  const beamMesh = useRef<THREE.InstancedMesh>(null)
  const fireMesh = useRef<THREE.InstancedMesh>(null)
  const zapLine = useRef<THREE.LineSegments>(null)
  const flatRing = useMemo(() => new THREE.RingGeometry(0.93, 1, 64).rotateX(-Math.PI / 2), [])
  const column = useMemo(() => new THREE.CylinderGeometry(1, 1, 1, 24, 1, true).translate(0, 0.5, 0), [])
  const fireMat = useMemo(() => shaderMaterial(FIRE, swarmClock), [])
  const columnMat = useMemo(() => shaderMaterial(COLUMN, swarmClock), [])
  const zapPositions = useMemo(() => new Float32Array(ZAP_VERTS * 3), [])

  useFrame((_, dt) => {
    stepFx(Math.min(dt, 0.05) * slowmo.rate)
    if (shardMesh.current) writeShards(shardMesh.current)
    if (ringMesh.current) writeBlasts(ringMesh.current, rings.items, 'ring')
    if (sphereMesh.current) writeBlasts(sphereMesh.current, spheres.items, 'sphere')
    if (fireMesh.current) writeBlasts(fireMesh.current, fires.items, 'fire')
    if (beamMesh.current) writeBlasts(beamMesh.current, beams.items, 'beam')
    if (zapLine.current) writeZaps(zapLine.current)
  })

  return (
    <group>
      <Pool cap={SHARD_CAP} meshRef={shardMesh}>
        <boxGeometry args={[0.5, 0.5, 0.5]} />
        <meshBasicMaterial {...glowing} side={THREE.FrontSide} />
      </Pool>
      <Pool cap={BLAST_CAP} meshRef={ringMesh}>
        <primitive object={flatRing} attach="geometry" />
        <meshBasicMaterial {...glowing} />
      </Pool>
      <Pool cap={BLAST_CAP} meshRef={sphereMesh}>
        <sphereGeometry args={[1, 20, 12]} />
        <meshBasicMaterial {...glowing} />
      </Pool>
      <Pool cap={BLAST_CAP} meshRef={fireMesh}>
        <sphereGeometry args={[1, 24, 16]} />
        <primitive object={fireMat} attach="material" />
      </Pool>
      <Pool cap={BLAST_CAP} meshRef={beamMesh}>
        <primitive object={column} attach="geometry" />
        <primitive object={columnMat} attach="material" />
      </Pool>
      <lineSegments ref={zapLine} frustumCulled={false}>
        <bufferGeometry>
          <bufferAttribute attach="attributes-position" args={[zapPositions, 3]} />
        </bufferGeometry>
        <lineBasicMaterial color={new THREE.Color(0.7, 1.1, 2.4)} blending={THREE.AdditiveBlending} transparent depthWrite={false} toneMapped={false} fog={false} />
      </lineSegments>
    </group>
  )
}

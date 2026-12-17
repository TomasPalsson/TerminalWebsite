'use client'

import React, { useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import type { Exhibit } from './exhibits'
import { Interactive } from './RoomExhibits'

const WAX = '#ff5a1f'

const VERT = /* glsl */ `
  varying vec3 vLocal;
  varying vec3 vEye;
  void main() {
    vLocal = position;
    vEye = (inverse(modelMatrix) * vec4(cameraPosition, 1.0)).xyz;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`

/** Ray-marches blobs of wax that really merge and pinch off, inside the glass (local space, y from 0 to uHeight) */
const FRAG = /* glsl */ `
  uniform float uTime;
  uniform float uHeight;
  varying vec3 vLocal;
  varying vec3 vEye;

  float smin(float a, float b, float k) {
    float h = max(k - abs(a - b), 0.0) / k;
    return min(a, b) - h * h * k * 0.25;
  }

  float wax(vec3 p) {
    float d = p.y - 0.018 - 0.004 * sin(uTime * 0.7 + p.x * 60.0);
    d = smin(d, uHeight - p.y - 0.004, 0.02);
    for (float i = 0.0; i < 6.0; i += 1.0) {
      float phase = i * 1.7;
      float cycle = 0.5 - 0.5 * cos(uTime * (0.16 + i * 0.017) + phase * 2.3);
      vec3 c = vec3(0.011 * sin(uTime * 0.31 + phase), mix(0.012, uHeight - 0.02, cycle), 0.011 * cos(uTime * 0.27 + phase * 1.4));
      float r = 0.0125 + 0.006 * sin(phase * 4.0 + 1.0);
      vec3 q = p - c;
      q.y *= 0.82 + 0.16 * sin(uTime * 0.6 + phase);
      d = smin(d, length(q) - r, 0.026);
    }
    return d;
  }

  void main() {
    vec3 dir = normalize(vLocal - vEye);
    vec3 p = vLocal;
    float travelled = 0.0;
    float glow = 0.0;
    bool hit = false;
    for (int i = 0; i < 40; i++) {
      float d = wax(p);
      glow += 0.0011 / (0.004 + max(d, 0.0));
      if (d < 0.0004) { hit = true; break; }
      p += dir * d * 0.9;
      travelled += d * 0.9;
      if (travelled > 0.12) break;
    }
    float level = clamp(p.y / uHeight, 0.0, 1.0);
    vec3 liquid = mix(vec3(0.95, 0.20, 0.06), vec3(0.42, 0.04, 0.16), clamp(vLocal.y / uHeight, 0.0, 1.0)) * 0.34;
    vec3 col = liquid + vec3(1.0, 0.30, 0.08) * min(glow, 1.0) * 0.28;
    if (hit) {
      vec2 e = vec2(0.0007, 0.0);
      vec3 n = normalize(vec3(wax(p + e.xyy) - wax(p - e.xyy), wax(p + e.yxy) - wax(p - e.yxy), wax(p + e.yyx) - wax(p - e.yyx)));
      // Lit from the bulb underneath, with light bleeding through the thin edges
      float under = 0.5 - 0.5 * n.y;
      float rim = pow(clamp(1.0 - abs(dot(n, dir)), 0.0, 1.0), 2.0);
      vec3 hot = mix(vec3(1.0, 0.40, 0.08), vec3(0.95, 0.12, 0.04), level);
      col = hot * (0.30 + under * 0.75 + rim * 0.5);
    }
    gl_FragColor = vec4(col * 0.85, 1.0);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`

/** Lava lamp with ray-marched wax */
export function LavaLamp({ exhibit }: { exhibit: Exhibit }) {
  const [, height] = exhibit.size
  const glassH = height * 0.62
  const baseH = height * 0.26
  const material = useRef<THREE.ShaderMaterial>(null)
  const light = useRef<THREE.PointLight>(null)
  const uniforms = useMemo(() => ({ uTime: { value: 0 }, uHeight: { value: glassH } }), [glassH])

  useFrame(({ clock }) => {
    const t = clock.getElapsedTime()
    if (material.current) material.current.uniforms.uTime.value = t + 20
    if (light.current) light.current.intensity = 0.42 + Math.sin(t * 0.5) * 0.07
  })

  // Waisted aluminium base, the classic silhouette
  const base = useMemo(
    () => [[0, 0], [0.056, 0], [0.057, 0.004], [0.034, baseH * 0.55], [0.0345, baseH * 0.62], [0.05, baseH]].map(([x, y]) => new THREE.Vector2(x, y)),
    [baseH]
  )

  return (
    <Interactive exhibit={exhibit}>
      {(highlighted) => {
        const metal = <meshStandardMaterial color="#c9c4ba" metalness={0.95} roughness={0.24} side={THREE.DoubleSide} emissive="#22c55e" emissiveIntensity={highlighted ? 0.3 : 0} />
        return (
          <group>
            <mesh castShadow receiveShadow>
              <latheGeometry args={[base, 48]} />
              {metal}
            </mesh>
            <group position={[0, baseH, 0]}>
              <mesh>
                <cylinderGeometry args={[0.028, 0.048, glassH, 40, 1, true]} onUpdate={(g) => centreOnBase(g, glassH)} />
                <shaderMaterial ref={material} vertexShader={VERT} fragmentShader={FRAG} uniforms={uniforms} />
              </mesh>
              <mesh position={[0, glassH / 2, 0]} raycast={() => null}>
                <cylinderGeometry args={[0.0295, 0.0495, glassH, 40, 1, true]} />
                <meshStandardMaterial color="#000" roughness={0.06} transparent blending={THREE.AdditiveBlending} depthWrite={false} />
              </mesh>
            </group>
            <mesh position={[0, baseH + glassH + 0.018, 0]} castShadow>
              <cylinderGeometry args={[0.02, 0.0305, 0.04, 40]} />
              {metal}
            </mesh>
            <pointLight ref={light} position={[0, baseH + glassH / 2, 0.02]} color={WAX} intensity={0.42} distance={1.4} decay={2} />
          </group>
        )
      }}
    </Interactive>
  )
}

/** Shifts the cylinder so y runs from 0 at the base, which is what the shader expects */
function centreOnBase(geometry: THREE.BufferGeometry, height: number) {
  if (geometry.userData.shifted) return
  geometry.userData.shifted = true
  geometry.translate(0, height / 2, 0)
}

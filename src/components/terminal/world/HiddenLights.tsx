'use client'

import React, { useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import { sceneStore, useSceneStore } from '../sceneStore'
import { WIDE_NOISE } from '../skyShaders'
import { HIDDEN_LIGHTS, nearestLight, release, type HiddenLight } from './lightHunt'
import { foxGoal } from './places/foxGoal'
import { groundAt } from './terrain'
import { worldUniforms } from './worldUniforms'

/** Close enough to catch, in metres */
const CATCH = 2.1
/** Seconds it takes to fly home */
const FLIGHT = 3.4

const VERT = /* glsl */ `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    // Turns about its upright axis only, like a curtain
    vec3 origin = (modelMatrix * vec4(0.0, 0.0, 0.0, 1.0)).xyz;
    vec3 to = normalize(vec3(cameraPosition.x - origin.x, 0.0, cameraPosition.z - origin.z));
    vec3 side = vec3(to.z, 0.0, -to.x);
    vec3 scale = vec3(length(modelMatrix[0].xyz), length(modelMatrix[1].xyz), 1.0);
    gl_Position = projectionMatrix * viewMatrix * vec4(origin + side * position.x * scale.x + vec3(0.0, position.y * scale.y, 0.0), 1.0);
  }
`
/** A scrap of aurora: a bright heart, and folds of light standing over it */
const FRAG = /* glsl */ `
  uniform float uTime;
  uniform float uSeed;
  uniform float uLevel;
  varying vec2 vUv;
  ${WIDE_NOISE}
  void main() {
    vec2 p = vUv - vec2(0.5, 0.3);
    float t = uTime * 0.6 + uSeed * 11.0;
    float heart = exp(-dot(p, p) * 260.0) * 2.4 + exp(-dot(p, p) * 42.0) * 0.55;
    float up = clamp(p.y / 0.66, 0.0, 1.0);
    float fold = p.x + (noise(vec2(p.y * 5.0 - t * 1.4, uSeed * 9.0)) - 0.5) * 0.34 * (0.25 + up);
    float curtain = exp(-fold * fold * mix(900.0, 130.0, up)) * smoothstep(-0.03, 0.04, p.y) * pow(1.0 - up, 1.5);
    float rays = 0.55 + 0.45 * noise(vec2(p.x * 40.0, t * 2.0));
    vec3 col = mix(vec3(0.15, 1.0, 0.45), vec3(0.72, 0.25, 1.0), smoothstep(0.1, 0.8, up + noise(vec2(t, uSeed)) * 0.2));
    vec3 light = vec3(0.75, 1.0, 0.85) * heart + col * curtain * rays * 1.5;
    float edge = smoothstep(0.5, 0.3, abs(vUv.x - 0.5)) * smoothstep(1.0, 0.85, vUv.y) * smoothstep(0.0, 0.1, vUv.y);
    gl_FragColor = vec4(light * edge * uLevel, 1.0);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`
const SHEET = new THREE.PlaneGeometry(1.5, 2.4).translate(0, 0.48, 0)

function Wisp({ light, index }: { light: HiddenLight; index: number }) {
  const found = useSceneStore((s) => s.lights.includes(light.id))
  const sheet = useRef<THREE.Mesh>(null)
  // Ones found on an earlier visit are already home
  const flown = useRef(found ? FLIGHT : 0)
  const base = groundAt(light.x, light.z) + light.up
  const material = useMemo(
    () => new THREE.ShaderMaterial({ vertexShader: VERT, fragmentShader: FRAG, uniforms: { uTime: worldUniforms.uTime, uSeed: { value: index * 0.37 }, uLevel: { value: 1 } }, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide }),
    [index]
  )
  useFrame(({ camera, clock }, delta) => {
    if (!sheet.current) return
    if (found) flown.current = Math.min(FLIGHT, flown.current + delta)
    const k = flown.current / FLIGHT
    sheet.current.visible = k < 1
    if (k >= 1) return
    const t = clock.elapsedTime + index * 2.1
    // Going home, it spirals up faster and faster
    const turn = k * k * 14
    sheet.current.position.set(light.x + Math.sin(t * 0.5) * 0.25 + Math.sin(turn) * k * 4, base + Math.sin(t * 0.9) * 0.12 + k * k * k * 70, light.z + Math.cos(t * 0.37) * 0.25 + Math.cos(turn) * k * 4)
    sheet.current.scale.setScalar(1 + k * 5)
    ;(sheet.current.material as THREE.ShaderMaterial).uniforms.uLevel.value = (0.85 + 0.15 * Math.sin(t * 2.3)) * (1 + Math.sin(Math.min(1, k * 4) * Math.PI) * 2)
    if (!found && sceneStore.getState().walk && Math.hypot(camera.position.x - light.x, camera.position.z - light.z) < CATCH) release(light.id)
  })
  return <mesh ref={sheet} geometry={SHEET} material={material} frustumCulled={false} raycast={() => null} />
}

/** Twelve pieces of the sky that fell down; walk up to one and it goes home */
export function HiddenLights() {
  const found = useSceneStore((s) => s.lights)
  const wait = useRef(0)
  useFrame(({ camera }, delta) => {
    wait.current -= delta
    if (wait.current > 0) return
    wait.current = 1
    // The fox knows where they are
    foxGoal.target = nearestLight(camera.position.x, camera.position.z, found)
  })
  return HIDDEN_LIGHTS.map((light, i) => <Wisp key={light.id} light={light} index={i} />)
}

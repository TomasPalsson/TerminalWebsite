'use client'

import React, { useEffect, useMemo } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import { worldUniforms } from '../worldUniforms'
import { FX, FZ, HOUSE, ground } from './farmLayout'
import type { SheepRig } from './farmSheepRig'
import type { Flock } from './farmWander'

/** Puffs of breath per sheep, and puffs of chimney smoke */
const PER_SHEEP = 3
const SMOKE = 16
const PERIOD = 3.4
const LIFE = 1.7
const SMOKE_LIFE = 9
export const CHIMNEY: [number, number, number] = [FX + HOUSE.front + 4.7, 0, FZ + HOUSE.zs[1] + 0.3]

const VERT = /* glsl */ `
  attribute float aAlpha;
  attribute float aSize;
  attribute vec3 aTint;
  uniform float uHeight;
  varying float vAlpha;
  varying vec3 vTint;
  void main() {
    vec4 mv = modelViewMatrix * vec4(position, 1.0);
    gl_Position = projectionMatrix * mv;
    gl_PointSize = aSize * uHeight * 0.5 * projectionMatrix[1][1] / max(0.1, -mv.z);
    vAlpha = aAlpha;
    vTint = aTint;
  }
`
const FRAG = /* glsl */ `
  varying float vAlpha;
  varying vec3 vTint;
  void main() {
    float d = length(gl_PointCoord - 0.5) * 2.0;
    float a = smoothstep(1.0, 0.2, d) * vAlpha;
    if (a < 0.003) discard;
    gl_FragColor = vec4(vTint, a);
    #include <colorspace_fragment>
  }
`

const N = 8 * PER_SHEEP + SMOKE
const BREATH = new THREE.Color('#d6e2f0')
const SMOKE_TINT = new THREE.Color('#a3b2c6')

/** Puff state kept outside React: where each was let go, and the age it had last frame */
class Puffs {
  readonly geometry = new THREE.BufferGeometry()
  readonly uniforms = { uHeight: { value: 720 } }
  private readonly at = new Float32Array(N * 3)
  private readonly alpha = new Float32Array(N)
  private readonly size = new Float32Array(N)
  private readonly from = new Float32Array(N * 3)
  private readonly face = new Float32Array(N * 2)
  private readonly age = new Float32Array(N)
  private readonly tmp = new THREE.Vector3()

  constructor() {
    const tint = new Float32Array(N * 3)
    for (let i = 0; i < N; i++) (i < N - SMOKE ? BREATH : SMOKE_TINT).toArray(tint, i * 3)
    const dynamic = (a: Float32Array, size: number) => new THREE.BufferAttribute(a, size).setUsage(THREE.DynamicDrawUsage)
    this.geometry.setAttribute('position', dynamic(this.at, 3))
    this.geometry.setAttribute('aAlpha', dynamic(this.alpha, 1))
    this.geometry.setAttribute('aSize', dynamic(this.size, 1))
    this.geometry.setAttribute('aTint', new THREE.BufferAttribute(tint, 3))
    this.geometry.boundingSphere = new THREE.Sphere(new THREE.Vector3(FX, 3, FZ), 40)
    for (let i = N - SMOKE; i < N; i++) this.age[i] = ((i - N + SMOKE) / SMOKE) * SMOKE_LIFE
  }

  /** `shown`: how many of the flock are there to breathe */
  breath(rig: SheepRig, flock: Flock, t: number, shown: number) {
    for (let k = 0; k < 8; k++)
      for (let j = 0; j < PER_SHEEP; j++) {
        const i = k * PER_SHEEP + j
        const age = (t + k * 1.13 + j * 0.2) % PERIOD
        const s = flock.sheep[k]
        // Let go at the nostrils, then drift on its own
        if (age < this.age[i]) {
          rig.nose(k, this.tmp)
          this.tmp.toArray(this.from, i * 3)
          this.face[i * 2] = Math.sin(s.yaw + s.look)
          this.face[i * 2 + 1] = Math.cos(s.yaw + s.look)
        }
        this.age[i] = age
        const u = age / LIFE
        const live = u < 1 && k < shown
        this.at[i * 3] = this.from[i * 3] + this.face[i * 2] * 0.3 * u + Math.sin(t + k) * 0.05 * u
        this.at[i * 3 + 1] = this.from[i * 3 + 1] + 0.22 * u * u + 0.04 * u
        this.at[i * 3 + 2] = this.from[i * 3 + 2] + this.face[i * 2 + 1] * 0.3 * u
        this.size[i] = 0.09 + 0.3 * Math.sqrt(u)
        this.alpha[i] = live ? 0.6 * Math.min(1, u * 8) * (1 - u) : 0
      }
  }

  smoke(t: number, dt: number) {
    const y = ground(CHIMNEY[0] - FX, CHIMNEY[2] - FZ) + HOUSE.ridge + 0.85
    for (let m = 0; m < SMOKE; m++) {
      const i = N - SMOKE + m
      this.age[i] = (this.age[i] + dt) % SMOKE_LIFE
      const u = this.age[i] / SMOKE_LIFE
      // Rises, and the wind from the sea leans it over the roofs
      this.at[i * 3] = CHIMNEY[0] + 1.8 * u * u + Math.sin(t * 0.7 + m * 2) * 0.25 * u
      this.at[i * 3 + 1] = y + 3.4 * Math.sqrt(u)
      this.at[i * 3 + 2] = CHIMNEY[2] + 0.9 * u + Math.cos(t * 0.5 + m) * 0.25 * u
      this.size[i] = 0.35 + 2.0 * u
      this.alpha[i] = 0.62 * Math.min(1, u * 10) * (1 - u) ** 1.1
    }
  }

  touch(height: number) {
    this.uniforms.uHeight.value = height
    this.geometry.attributes.position.needsUpdate = true
    this.geometry.attributes.aAlpha.needsUpdate = true
    this.geometry.attributes.aSize.needsUpdate = true
  }
}

/** Breath hanging in the cold air in front of every sheep, and smoke from the middle house */
export function FarmBreath({ rig, flock, shown }: { rig: SheepRig; flock: Flock; shown: number }) {
  const puffs = useMemo(() => new Puffs(), [])
  const material = useMemo(
    () => new THREE.ShaderMaterial({ vertexShader: VERT, fragmentShader: FRAG, uniforms: puffs.uniforms, transparent: true, depthWrite: false }),
    [puffs]
  )
  useEffect(
    () => () => {
      puffs.geometry.dispose()
      material.dispose()
    },
    [puffs, material]
  )
  useFrame(({ size, gl }, dt) => {
    const t = worldUniforms.uTime.value
    puffs.breath(rig, flock, t, shown)
    puffs.smoke(t, Math.min(dt, 0.1))
    puffs.touch(size.height * gl.getPixelRatio())
  })
  return <points geometry={puffs.geometry} material={material} frustumCulled={false} raycast={() => null} />
}

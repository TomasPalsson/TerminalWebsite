'use client'

import React from 'react'
import * as THREE from 'three'
import { NOSTRIL } from './horsesCoat'
import { neckPose, toWorld, type NeckPose } from './horsesPose'
import type { V3 } from './horsesSdf'

/** Puffs a nostril: a few at each end of the breath */
const PER_NOSTRIL = 7
const LIFE = 1.9

const VERT = /* glsl */ `
  attribute vec2 aPuff;
  uniform float uScale;
  varying float vFade;
  void main() {
    vec4 mv = modelViewMatrix * vec4(position, 1.0);
    gl_Position = projectionMatrix * mv;
    float age = aPuff.x;
    vFade = smoothstep(0.0, 0.12, age) * (1.0 - smoothstep(0.35, 1.0, age)) * step(age, 0.999);
    gl_PointSize = (0.05 + 0.2 * sqrt(age)) * uScale / max(0.1, -mv.z);
  }
`
const FRAG = /* glsl */ `
  varying float vFade;
  void main() {
    float d = length(gl_PointCoord - 0.5) * 2.0;
    float soft = pow(max(0.0, 1.0 - d), 1.8);
    gl_FragColor = vec4(vec3(0.72, 0.8, 0.9), soft * vFade * 0.34);
  }
`

export type Breather = { x: number; y: number; z: number; heading: number; neck: NeckPose; speed: number }

/** Breath that smokes in the cold, rising and thinning on the wind */
export class SteamSim {
  readonly geometry = new THREE.BufferGeometry()
  readonly material = new THREE.ShaderMaterial({ vertexShader: VERT, fragmentShader: FRAG, transparent: true, depthWrite: false, uniforms: { uScale: { value: 600 } } })
  private age: Float32Array
  private vel: Float32Array
  private last: Float32Array

  constructor(horses: number) {
    const n = horses * 2 * PER_NOSTRIL
    this.age = new Float32Array(n).fill(LIFE)
    this.vel = new Float32Array(n * 3)
    this.last = new Float32Array(horses * 2)
    this.geometry.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * 3), 3).setUsage(THREE.DynamicDrawUsage))
    this.geometry.setAttribute('aPuff', new THREE.BufferAttribute(new Float32Array(n * 2).fill(1), 2).setUsage(THREE.DynamicDrawUsage))
  }

  /** Moves every puff on, and lets each horse that is breathing out start new ones */
  update(t: number, dt: number, horses: readonly Breather[], pixels: number) {
    const pos = this.geometry.attributes.position as THREE.BufferAttribute
    const puff = this.geometry.attributes.aPuff as THREE.BufferAttribute
    this.material.uniforms.uScale.value = pixels
    horses.forEach((h, i) => {
      const run = h.speed > 2
      const out = ((t + i * 1.1) % (run ? 0.55 : 3.4)) / (run ? 0.55 : 3.4) < (run ? 0.5 : 0.2)
      const ahead = toWorld(rotAhead(h.neck), 0, 0, 0, h.heading)
      for (const side of [-1, 1]) {
        const slot = i * 2 + (side + 1) / 2
        const nose = toWorld(neckPose([side * NOSTRIL[0], NOSTRIL[1], NOSTRIL[2]], 1, true, h.neck), h.x, h.y, h.z, h.heading)
        for (let k = 0; k < PER_NOSTRIL; k++) this.advance(slot * PER_NOSTRIL + k, slot, t, dt, out, nose, ahead, pos, puff)
      }
    })
    pos.needsUpdate = true
    puff.needsUpdate = true
  }

  /** One puff: ages, is born again at the nostril if it is time, drifts */
  private advance(p: number, slot: number, t: number, dt: number, out: boolean, nose: V3, ahead: V3, pos: THREE.BufferAttribute, puff: THREE.BufferAttribute) {
    const { age, vel, last } = this
    age[p] += dt
    if (age[p] >= LIFE && out && t - last[slot] > 0.12) {
      age[p] = 0
      last[slot] = t
      pos.setXYZ(p, nose[0], nose[1], nose[2])
      vel.set([ahead[0] * 0.55, ahead[1] * 0.4 + 0.12, ahead[2] * 0.55], p * 3)
    }
    if (age[p] < LIFE) {
      vel[p * 3 + 1] += 0.1 * dt
      for (let a = 0; a < 3; a++) {
        vel[p * 3 + a] *= 1 - 0.7 * dt
        ;(pos.array as Float32Array)[p * 3 + a] += vel[p * 3 + a] * dt
      }
    }
    puff.setXY(p, Math.min(1, age[p] / LIFE), 0)
  }
}

/** Which way the muzzle points with the neck in this pose, in horse space */
function rotAhead(neck: NeckPose): V3 {
  const a = neckPose([0, 0, 0.5], 1, true, neck)
  const b = neckPose([0, 0, 0], 1, true, neck)
  const d: V3 = [a[0] - b[0], a[1] - b[1], a[2] - b[2]]
  const len = Math.hypot(...d) || 1
  return [d[0] / len, d[1] / len, d[2] / len]
}

export function Steam({ sim }: { sim: SteamSim }) {
  return <points geometry={sim.geometry} material={sim.material} frustumCulled={false} renderOrder={5} />
}

'use client'

import React from 'react'
import * as THREE from 'three'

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

/** Half the distance between the nostrils, and how far back from the tip of the nose they open */
const APART = 0.042
const BACK = 0.03

/** A nose in the world: its tip, the way the face points, and how fast its horse is going */
export type Breather = { nose: THREE.Vector3; ahead: THREE.Vector3; speed: number }

const UP = new THREE.Vector3(0, 1, 0)
const [side, nostril] = [new THREE.Vector3(), new THREE.Vector3()]
/** How big a puff gets, metres across: the ball it is culled by is that much wider than the puffs' middles */
const WIDE = 0.3
const PUFF = new THREE.Vector3()

/** Breath that smokes in the cold, rising and thinning on the wind */
export class SteamSim {
  readonly geometry = new THREE.BufferGeometry()
  readonly material = new THREE.ShaderMaterial({ vertexShader: VERT, fragmentShader: FRAG, transparent: true, depthWrite: false, uniforms: { uScale: { value: 600 } } })
  private age: Float32Array
  private vel: Float32Array
  private last: Float32Array
  /** All the breath there is lies in this ball, so that none is drawn while it is out of the picture */
  private readonly ball = new THREE.Sphere()

  constructor(horses: number) {
    const n = horses * 2 * PER_NOSTRIL
    this.age = new Float32Array(n).fill(LIFE)
    this.vel = new Float32Array(n * 3)
    this.last = new Float32Array(horses * 2)
    this.geometry.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * 3), 3).setUsage(THREE.DynamicDrawUsage))
    this.geometry.setAttribute('aPuff', new THREE.BufferAttribute(new Float32Array(n * 2).fill(1), 2).setUsage(THREE.DynamicDrawUsage))
    this.geometry.boundingSphere = this.ball
  }

  /** Puts the ball round the puffs that are in the air: their middle, and as far as the furthest lies from it */
  private bound(pos: THREE.BufferAttribute) {
    const { age, ball } = this
    let live = 0
    PUFF.set(0, 0, 0)
    for (let p = 0; p < age.length; p++) {
      if (age[p] >= LIFE) continue
      PUFF.x += pos.getX(p)
      PUFF.y += pos.getY(p)
      PUFF.z += pos.getZ(p)
      live += 1
    }
    ball.radius = 0
    if (!live) return
    ball.center.copy(PUFF).divideScalar(live)
    for (let p = 0; p < age.length; p++) {
      if (age[p] < LIFE) ball.radius = Math.max(ball.radius, ball.center.distanceTo(PUFF.fromBufferAttribute(pos, p)))
    }
    ball.radius += WIDE
  }

  /** Moves every puff on, and lets each horse that is breathing out start new ones */
  update(t: number, dt: number, horses: readonly Breather[], pixels: number) {
    const pos = this.geometry.attributes.position as THREE.BufferAttribute
    const puff = this.geometry.attributes.aPuff as THREE.BufferAttribute
    this.material.uniforms.uScale.value = pixels
    horses.forEach((h, i) => {
      const run = h.speed > 2
      const out = ((t + i * 1.1) % (run ? 0.55 : 3.4)) / (run ? 0.55 : 3.4) < (run ? 0.5 : 0.2)
      side.crossVectors(UP, h.ahead).normalize()
      for (const hand of [-1, 1]) {
        const slot = i * 2 + (hand + 1) / 2
        nostril.copy(h.nose).addScaledVector(side, hand * APART).addScaledVector(h.ahead, -BACK)
        for (let k = 0; k < PER_NOSTRIL; k++) this.advance(slot * PER_NOSTRIL + k, slot, t, dt, out, nostril, h.ahead, pos, puff)
      }
    })
    pos.needsUpdate = true
    puff.needsUpdate = true
    this.bound(pos)
  }

  /** One puff: ages, is born again at the nostril if it is time, drifts */
  private advance(p: number, slot: number, t: number, dt: number, out: boolean, nose: THREE.Vector3, ahead: THREE.Vector3, pos: THREE.BufferAttribute, puff: THREE.BufferAttribute) {
    const { age, vel, last } = this
    age[p] += dt
    if (age[p] >= LIFE && out && t - last[slot] > 0.12) {
      age[p] = 0
      last[slot] = t
      pos.setXYZ(p, nose.x, nose.y, nose.z)
      vel[p * 3] = ahead.x * 0.55
      vel[p * 3 + 1] = ahead.y * 0.4 + 0.12
      vel[p * 3 + 2] = ahead.z * 0.55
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

export function Steam({ sim }: { sim: SteamSim }) {
  return <points geometry={sim.geometry} material={sim.material} renderOrder={5} />
}

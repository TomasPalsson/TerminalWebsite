'use client'

import React, { useMemo, useRef } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import * as THREE from 'three'
import { playFx } from '../../../utils/roomFx'
import { sceneStore } from '../sceneStore'
import { useTouchDevice } from '../useTouchDevice'
import { floorAt } from './colliders'
import { assistAim, brushPast, clearBrush, hitTarget, landedWide, newBrush, type Brush } from './targets'
import { wishes } from './wishes'

const BALLS = 14
const FLAKES = 26
const SPEED = 15
const GRAVITY = 9.8
const RADIUS = 0.055
const COOLDOWN = 0.28

/** `brush`: the target it has come nearest to on this throw, to be told of a near miss when it comes down */
type Ball = { at: THREE.Vector3; velocity: THREE.Vector3; flying: boolean; brush: Brush }
type Burst = { at: THREE.Vector3; age: number }

/** How far off a target a throw may be, in radians, and still be helped onto it: a thumb aims worse than a mouse */
const CONE = { thumb: 0.2, mouse: 0.07 } as const

const DIR = new THREE.Vector3()

function launch(balls: Ball[], index: number, camera: THREE.Camera, cone: number) {
  const ball = balls[index % BALLS]
  camera.getWorldDirection(DIR)
  ball.at.copy(camera.position).addScaledVector(DIR, 0.5)
  ball.at.y -= 0.18
  if (!assistAim(ball.at, DIR, SPEED, GRAVITY, cone, ball.velocity)) {
    ball.velocity.copy(DIR).multiplyScalar(SPEED)
    ball.velocity.y += 1.8
  }
  ball.flying = true
  clearBrush(ball.brush)
  if (sceneStore.getState().sound) playFx('whoosh')
}

/** Moves a ball: whether it has hit something, come down on the ground, or flies on (null) */
function fly({ at, velocity, brush }: Ball, dt: number): 'hit' | 'down' | null {
  velocity.y -= GRAVITY * dt
  at.addScaledVector(velocity, dt)
  if (hitTarget(at, velocity)) return 'hit'
  brushPast(at, brush)
  return at.y < floorAt(at.x, at.z) + RADIUS ? 'down' : null
}

const POSE = new THREE.Object3D()

function burstPoints(bursts: Burst[], points: THREE.BufferAttribute, seeds: Float32Array) {
  bursts.forEach(({ at, age }, b) => {
    for (let i = 0; i < FLAKES; i++) {
      const k = (b * FLAKES + i) * 3
      if (age > 0.9) points.setXYZ(k / 3, 0, -999, 0)
      else points.setXYZ(k / 3, at.x + (seeds[k] - 0.5) * 3.4 * age, at.y + seeds[k + 1] * 2.6 * age - 4.5 * age * age, at.z + (seeds[k + 2] - 0.5) * 3.4 * age)
    }
  })
  points.needsUpdate = true
}

/** Made and thrown with F or the right mouse button */
export function Snowballs() {
  const camera = useThree((s) => s.camera)
  const thumb = useTouchDevice()
  const mesh = useRef<THREE.InstancedMesh>(null)
  const dust = useRef<THREE.Points>(null)
  const state = useRef({ balls: Array.from({ length: BALLS }, (): Ball => ({ at: new THREE.Vector3(0, -999, 0), velocity: new THREE.Vector3(), flying: false, brush: newBrush() })), bursts: Array.from({ length: 6 }, (): Burst => ({ at: new THREE.Vector3(), age: 9 })), thrown: 0, burst: 0, wait: 0, asked: wishes.throws })
  const geometry = useMemo(() => {
    const g = new THREE.BufferGeometry()
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(6 * FLAKES * 3).fill(-999), 3))
    return g
  }, [])
  const seeds = useMemo(() => Float32Array.from({ length: 6 * FLAKES * 3 }, (_, i) => (Math.sin(i * 78.233) * 43758.5453) % 1).map(Math.abs), [])

  useFrame((_, delta) => {
    const s = state.current
    s.wait -= delta
    if (wishes.throws !== s.asked) {
      s.asked = wishes.throws
      if (s.wait <= 0 && !sceneStore.getState().travelling) {
        s.wait = COOLDOWN
        launch(s.balls, s.thrown++, camera, thumb ? CONE.thumb : CONE.mouse)
      }
    }
    const dt = Math.min(delta, 0.05) / 2
    s.balls.forEach((ball, i) => {
      const end = ball.flying ? (fly(ball, dt) ?? fly(ball, dt)) : null
      if (end) {
        ball.flying = false
        const burst = s.bursts[s.burst++ % s.bursts.length]
        burst.at.copy(ball.at)
        burst.age = 0
        // Down in the snow near a light it had to hit: told to come closer
        if (end === 'down') landedWide(ball.brush)
        if (sceneStore.getState().sound) playFx('crunchSnow')
      }
      POSE.position.copy(ball.at)
      POSE.scale.setScalar(ball.flying ? 1 : 0.001)
      POSE.updateMatrix()
      mesh.current?.setMatrixAt(i, POSE.matrix)
    })
    if (mesh.current) mesh.current.instanceMatrix.needsUpdate = true
    s.bursts.forEach((b) => (b.age += delta))
    if (dust.current) burstPoints(s.bursts, dust.current.geometry.attributes.position as THREE.BufferAttribute, seeds)
  })
  return (
    <>
      <instancedMesh ref={mesh} args={[undefined, undefined, BALLS]} frustumCulled={false} castShadow raycast={() => null}>
        <icosahedronGeometry args={[RADIUS, 2]} />
        <meshStandardMaterial color="#e6eefa" roughness={0.9} />
      </instancedMesh>
      <points ref={dust} geometry={geometry} frustumCulled={false} raycast={() => null}>
        <pointsMaterial color="#e6eefa" size={0.045} transparent opacity={0.85} depthWrite={false} />
      </points>
    </>
  )
}

'use client'

import React, { useEffect, useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { slopeAt, groundAt } from '../terrain'

/** What the fox leaves behind it. One fox, so one bus: the fox writes, the meshes below read. */
export const trail = {
  prints: { count: 0, at: new Float32Array(120 * 4) },
  puffs: { count: 0, at: new Float32Array(8), power: 0 },
}

const RING = 120
const SNOW = new THREE.Color('#dfe9f5')
const DENT = new THREE.Color('#9fb3cf')

export function leavePrint(x: number, z: number, yaw: number, time: number) {
  const { prints } = trail
  prints.at.set([x, z, yaw, time], (prints.count % RING) * 4)
  prints.count += 1
}

/** A puff of snow at a point; `power` 1 is a dive, a tenth a paw kicking up a little */
export function kickSnow(x: number, y: number, z: number, power: number) {
  const { puffs } = trail
  puffs.at.set([x, y, z, power], (puffs.count % 2) * 4)
  puffs.count += 1
  puffs.power = power
}

/** A dent in the snow: a pad and four toes, lying flat */
function printGeometry(): THREE.BufferGeometry {
  const part = (x: number, z: number, rx: number, rz: number) => new THREE.CircleGeometry(1, 10).rotateX(-Math.PI / 2).scale(rx, 1, rz).translate(x, 0, z)
  return mergeGeometries([part(0, -0.006, 0.0125, 0.0105), part(-0.0165, 0.016, 0.0058, 0.0075), part(-0.0056, 0.0235, 0.0058, 0.0078), part(0.0056, 0.0235, 0.0058, 0.0078), part(0.0165, 0.016, 0.0058, 0.0075)])
}

const UP = new THREE.Vector3(0, 1, 0)
const [ALIGN, TURN, NORMAL, SCALE, ORIGIN] = [new THREE.Quaternion(), new THREE.Quaternion(), new THREE.Vector3(), new THREE.Vector3(1, 1, 1), new THREE.Vector3()]
const [MATRIX, SHADE] = [new THREE.Matrix4(), new THREE.Color()]

/** A ring of 120 small marks on the ground that fade into the snow as they age */
export function PawPrints() {
  const mesh = useRef<THREE.InstancedMesh>(null)
  const geometry = useMemo(printGeometry, [])
  const seen = useRef(0)
  const tick = useRef(0)
  useEffect(() => {
    const m = mesh.current
    if (m) m.count = 0
  }, [])
  useFrame(({ clock }) => {
    const m = mesh.current
    if (!m) return
    const { prints } = trail
    for (; seen.current < prints.count; seen.current++) {
      const i = seen.current % RING
      const [x, z, yaw] = [prints.at[i * 4], prints.at[i * 4 + 1], prints.at[i * 4 + 2]]
      const [sx, sz] = slopeAt(x, z, 0.3)
      NORMAL.set(-sx, 1, -sz).normalize()
      ALIGN.setFromUnitVectors(UP, NORMAL)
      TURN.setFromAxisAngle(UP, yaw)
      m.setMatrixAt(i, MATRIX.compose(ORIGIN.set(x, groundAt(x, z) + 0.004, z), ALIGN.multiply(TURN), SCALE))
    }
    m.count = Math.min(prints.count, RING)
    m.instanceMatrix.needsUpdate = true
    // Fresh marks are dark, old ones filled in by the wind
    if (++tick.current % 20 === 0 && m.instanceColor) {
      for (let i = 0; i < m.count; i++) m.setColorAt(i, SHADE.copy(DENT).lerp(SNOW, Math.min(1, (clock.elapsedTime - prints.at[i * 4 + 3]) / 70)))
      m.instanceColor.needsUpdate = true
    }
  })
  return (
    <instancedMesh ref={mesh} args={[geometry, undefined, RING]} frustumCulled={false} receiveShadow>
      <meshStandardMaterial color="#ffffff" roughness={1} polygonOffset polygonOffsetFactor={-3} polygonOffsetUnits={-3} />
      <instancedBufferAttribute attach="instanceColor" args={[new Float32Array(RING * 3).fill(1), 3]} />
    </instancedMesh>
  )
}

const FLAKES = 84
type Flakes = { p: Float32Array; v: Float32Array; life: Float32Array; size: Float32Array; alive: number }

function flakes(): Flakes {
  return { p: new Float32Array(FLAKES * 3), v: new Float32Array(FLAKES * 3), life: new Float32Array(FLAKES), size: new Float32Array(FLAKES), alive: 0 }
}

function spawn(f: Flakes, x: number, y: number, z: number, power: number, next: () => number) {
  const n = Math.max(6, Math.round(FLAKES * power))
  for (let k = 0; k < n; k++) {
    const i = (Math.floor(next() * FLAKES) + k) % FLAKES
    const [a, up, out] = [next() * Math.PI * 2, 1.2 + next() * 2.4 * power, 0.4 + next() * 1.4 * power]
    f.p.set([x + Math.cos(a) * 0.05, y + 0.02, z + Math.sin(a) * 0.05], i * 3)
    f.v.set([Math.cos(a) * out, up, Math.sin(a) * out], i * 3)
    f.life[i] = 0.7 + next() * 0.7
    f.size[i] = 0.025 + next() * 0.05 * (0.5 + power)
  }
  f.alive = 1.6
}

/** A soft clump of powder: a bright core with a ragged, fading edge */
function puffTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = 64
  const ctx = canvas.getContext('2d')
  if (ctx) {
    const fade = ctx.createRadialGradient(32, 32, 0, 32, 32, 31)
    fade.addColorStop(0, 'rgba(255,255,255,0.5)')
    fade.addColorStop(0.3, 'rgba(255,255,255,0.3)')
    fade.addColorStop(0.65, 'rgba(255,255,255,0.14)')
    fade.addColorStop(1, 'rgba(255,255,255,0)')
    ctx.fillStyle = fade
    ctx.fillRect(0, 0, 64, 64)
    // A few grains so the cloud is not a perfect disc
    for (let k = 0; k < 10; k++) {
      const a = k * 2.4
      ctx.fillStyle = `rgba(255,255,255,${0.1 + (k % 3) * 0.05})`
      ctx.beginPath()
      ctx.arc(32 + Math.cos(a) * 14, 32 + Math.sin(a) * 14, 5 + (k % 4) * 1.5, 0, Math.PI * 2)
      ctx.fill()
    }
  }
  return new THREE.CanvasTexture(canvas)
}

/** Snow thrown up when it dives or kicks off at a gallop: soft puffs that arc, swell and settle */
export function SnowBurst() {
  const mesh = useRef<THREE.InstancedMesh>(null)
  const f = useMemo(flakes, [])
  const seen = useRef(0)
  const next = useMemo(() => {
    let state = 0.37
    return () => (state = (state * 9301 + 49297) % 233280) / 233280
  }, [])
  const map = useMemo(puffTexture, [])
  useEffect(() => () => map.dispose(), [map])
  useFrame(({ camera }, delta) => {
    const m = mesh.current
    if (!m) return
    const { puffs } = trail
    for (; seen.current < puffs.count; seen.current++) {
      const i = (seen.current % 2) * 4
      spawn(f, puffs.at[i], puffs.at[i + 1], puffs.at[i + 2], puffs.at[i + 3], next)
    }
    if (f.alive <= 0) return void (m.count = 0)
    f.alive -= delta
    m.count = FLAKES
    for (let i = 0; i < FLAKES; i++) {
      f.life[i] -= delta
      const live = f.life[i] > 0
      for (let k = 0; k < 3; k++) f.p[i * 3 + k] += f.v[i * 3 + k] * delta * (live ? 1 : 0)
      f.v[i * 3 + 1] -= 7 * delta
      f.v[i * 3] *= 0.97
      f.v[i * 3 + 1] *= 0.985
      f.v[i * 3 + 2] *= 0.97
      // Swells as it spreads, then thins away
      const age = 1 - Math.max(0, f.life[i]) / 1.4
      const s = live ? f.size[i] * (0.8 + age * 1.2) * Math.min(1, f.life[i] * 2.5) : 0
      // A puff never sinks into the ground: its lower edge rests on it
      const floor = groundAt(f.p[i * 3], f.p[i * 3 + 2]) + s * 0.5 + 0.01
      if (f.p[i * 3 + 1] < floor) f.p[i * 3 + 1] = floor
      m.setMatrixAt(i, MATRIX.compose(ORIGIN.set(f.p[i * 3], f.p[i * 3 + 1], f.p[i * 3 + 2]), camera.quaternion, SCALE.set(s, s, s)))
    }
    SCALE.set(1, 1, 1)
    m.instanceMatrix.needsUpdate = true
  })
  const geometry = useMemo(() => new THREE.PlaneGeometry(1, 1), [])
  return (
    <instancedMesh ref={mesh} args={[geometry, undefined, FLAKES]} frustumCulled={false}>
      <meshBasicMaterial map={map} color="#cfdcf0" transparent depthWrite={false} opacity={0.6} />
    </instancedMesh>
  )
}

'use client'

import React, { useMemo, useRef, useState } from 'react'
import { useFrame } from '@react-three/fiber'
import { Html } from '@react-three/drei'
import * as THREE from 'three'
import { ChestTag } from './hudGold'
import { priceFor, CHEST_REACH } from './simChests'
import { heightAt } from './terrain'
import type { Run } from './types'

/** Chest palette: violet body, gold trim, a white-hot lock. The pillar is gold when you can pay, a cold violet when you cannot. */
const BODY = '#4c2fa0'
const GOLD = '#ffc933'
const LOCK = '#fff2b0'
const CAN = new THREE.Color('#ffd24a')
const CANNOT = new THREE.Color('#8f7ad8')
const PILLAR_H = 80

const gold = new THREE.MeshStandardMaterial({ color: GOLD, emissive: GOLD, emissiveIntensity: 0.35, metalness: 0.9, roughness: 0.3 })
const body = new THREE.MeshStandardMaterial({ color: BODY, emissive: '#2a1670', emissiveIntensity: 0.5, metalness: 0.4, roughness: 0.5 })
const lock = new THREE.MeshBasicMaterial({ color: LOCK })
const glow = new THREE.MeshBasicMaterial({ color: GOLD, transparent: true, opacity: 0.22, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide })

const box = (w: number, h: number, d: number) => new THREE.BoxGeometry(w, h, d)
/** A half cylinder lying along x, round side up: the lid */
function halfRound(r: number, len: number) {
  const g = new THREE.CylinderGeometry(r, r, len, 20, 1, false, 0, Math.PI)
  g.rotateZ(Math.PI / 2)
  return g
}
const GEO = {
  base: box(1.1, 0.6, 0.7), strap: box(0.14, 0.62, 0.74), lid: halfRound(0.35, 1.1), lidStrap: halfRound(0.37, 0.14),
  lock: box(0.16, 0.2, 0.06), ring: new THREE.RingGeometry(CHEST_REACH - 0.12, CHEST_REACH, 48), halo: new THREE.CircleGeometry(1.7, 32),
  pillar: new THREE.CylinderGeometry(0.4, 0.5, PILLAR_H, 16, 1, true),
}

/** Light pillar: brightest at the foot, fading up; no pow() on anything that can go negative */
const pillarMaterial = () =>
  new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
    uniforms: { uColor: { value: new THREE.Color(GOLD) }, uTime: { value: 0 }, uFade: { value: 1 } },
    vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: `varying vec2 vUv; uniform vec3 uColor; uniform float uTime; uniform float uFade;
      void main() {
        float a = 1.0 - vUv.y;
        float fade = a * a;
        float bands = 0.7 + 0.3 * sin(vUv.y * 60.0 - uTime * 4.0);
        gl_FragColor = vec4(uColor * (0.8 + fade), (fade * bands * 0.5 + 0.02) * uFade);
      }`,
  })

/** One chest: it sits on the ground, its lid cracks open when you are in reach, the lock pulses */
function ChestModel({ run, id }: { run: React.RefObject<Run>; id: number }) {
  const root = useRef<THREE.Group>(null)
  const lid = useRef<THREE.Group>(null)
  const lockMesh = useRef<THREE.Mesh>(null)
  const pillar = useMemo(() => pillarMaterial(), [])
  const pillarMesh = useRef<THREE.Mesh>(null)
  const open = useRef(0)

  useFrame(({ clock }) => {
    const r = run.current
    const c = r.chests.find((o) => o.id === id)
    if (!c || !root.current || !lid.current || !lockMesh.current) return
    const y = heightAt(c.x, c.z)
    root.current.position.set(c.x, y, c.z)
    const near = Math.hypot(c.x - r.player.x, c.z - r.player.z) <= CHEST_REACH
    open.current += ((near ? 0.55 : 0) - open.current) * 0.15
    lid.current.rotation.x = -open.current
    const t = clock.elapsedTime
    root.current.rotation.y = Math.atan2(r.player.x - c.x, r.player.z - c.z) * 0.15 + id
    lockMesh.current.scale.setScalar(1 + Math.sin(t * 5 + id) * 0.2)
    const u = (pillarMesh.current?.material as THREE.ShaderMaterial).uniforms
    u.uTime.value = t
    // Standing in the pillar would white out the screen: fade it out within 6 m
    u.uFade.value = Math.min(1, Math.max(0.12, (Math.hypot(c.x - r.player.x, c.z - r.player.z) - 1.5) / 5))
    ;(u.uColor.value as THREE.Color).copy(r.gold >= priceFor(r) ? CAN : CANNOT)
  })

  return (
    <group ref={root}>
      <mesh geometry={GEO.base} material={body} position={[0, 0.3, 0]} />
      <mesh geometry={GEO.strap} material={gold} position={[-0.38, 0.3, 0]} />
      <mesh geometry={GEO.strap} material={gold} position={[0.38, 0.3, 0]} />
      <group ref={lid} position={[0, 0.6, -0.35]}>
        <mesh geometry={GEO.lid} material={body} position={[0, 0, 0.35]} />
        <mesh geometry={GEO.lidStrap} material={gold} position={[-0.38, 0, 0.35]} />
        <mesh geometry={GEO.lidStrap} material={gold} position={[0.38, 0, 0.35]} />
      </group>
      <mesh ref={lockMesh} geometry={GEO.lock} material={lock} position={[0, 0.58, 0.37]} />
      <mesh geometry={GEO.halo} material={glow} rotation-x={-Math.PI / 2} position={[0, 0.04, 0]} />
      <mesh geometry={GEO.ring} material={glow} rotation-x={-Math.PI / 2} position={[0, 0.05, 0]} />
      <mesh ref={pillarMesh} geometry={GEO.pillar} material={pillar} position={[0, PILLAR_H / 2, 0]} />
      <Html position={[0, 1.9, 0]} center zIndexRange={[5, 0]} style={{ pointerEvents: 'none' }}>
        <ChestTag />
      </Html>
    </group>
  )
}

/** Every chest standing in the world (at most eight at once); the list is re-read when a chest appears or is opened */
export function Chests({ run }: { run: React.RefObject<Run> }) {
  const [ids, setIds] = useState<number[]>([])
  useFrame(() => {
    const now = run.current.chests.map((c) => c.id)
    if (now.join() !== ids.join()) setIds(now)
  })
  return (
    <group>
      {ids.map((id) => (
        <ChestModel key={id} run={run} id={id} />
      ))}
    </group>
  )
}

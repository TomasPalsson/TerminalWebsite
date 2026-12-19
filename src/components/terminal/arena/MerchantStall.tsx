'use client'

import React, { useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import { heightAt } from './terrain'
import { beamMaterial } from './merchantShader'
import type { Run } from './types'

/** The dealer's palette: a dark stall, a violet cloak, magenta neon, green screens, cyan eyes */
const PAL = { dark: '#0b0f14', cloth: '#24163f', neon: '#ff3df2', screen: '#22c55e', eyes: '#7df9ff' }
/** Seconds to materialise, to wave goodbye before the glitch-out, and to glitch out */
const IN = 1.4
const WAVE = 0.9
const OUT = 1.0
const HEAD_TURN = 1.1

const std = (color: string, emissive = '#000000') => new THREE.MeshStandardMaterial({ color, emissive, emissiveIntensity: 0.6, roughness: 0.7, metalness: 0.2 })
const bright = (color: string) => new THREE.MeshBasicMaterial({ color })
const MAT = { dark: std(PAL.dark), cloth: std(PAL.cloth, '#1b0f33'), neon: bright(PAL.neon), screen: bright(PAL.screen), eyes: bright(PAL.eyes), black: bright('#000000') }

const box = (w: number, h: number, d: number) => new THREE.BoxGeometry(w, h, d)
const GEO = {
  counter: box(2.2, 1, 0.7), trim: box(2.26, 0.05, 0.76), post: box(0.08, 2.5, 0.08), wall: box(2.2, 1.8, 0.06), screens: box(1.2, 0.5, 0.02),
  awning: box(2.6, 0.06, 1.7), valance: box(2.6, 0.14, 0.04), plate: box(1.3, 0.4, 0.05), chevron: box(0.3, 0.06, 0.04), cursor: box(0.2, 0.06, 0.04), crate: box(0.34, 0.22, 0.3), holo: new THREE.OctahedronGeometry(0.14),
  robe: new THREE.CylinderGeometry(0.22, 0.44, 1.25, 10), hood: new THREE.SphereGeometry(0.2, 12, 10), peak: new THREE.ConeGeometry(0.18, 0.32, 8), face: new THREE.SphereGeometry(0.15, 10, 8), eye: box(0.07, 0.025, 0.02), arm: box(0.1, 0.5, 0.1),
  beam: new THREE.CylinderGeometry(1.5, 1.5, 5, 24, 1, true), ring: new THREE.RingGeometry(0.92, 1, 40),
}

const smooth = (t: number) => (t <= 0 ? 0 : t >= 1 ? 1 : t * t * (3 - 2 * t))
/** Shortest turn from a to b, radians */
const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a))

type Refs = { root: THREE.Group; stall: THREE.Group; clerk: THREE.Group; head: THREE.Group; eyes: THREE.Group; arm: THREE.Group; cursor: THREE.Mesh; holo: THREE.Mesh; ring: THREE.Mesh; light: THREE.PointLight }
/** Ref callback maker: each mesh or group of the rig reports itself under its name */
type Setter = <K extends keyof Refs>(k: K) => (o: Refs[K] | null) => void

type Anim = { p: number; wave: number; visit: number; yaw: number; run: Run | null }

/** Moves the progress p: up while the dealer is here, and after the goodbye wave, back down while it glitches out */
function advance(a: Anim, here: boolean, dt: number) {
  if (here) {
    a.wave = 0
    a.p = Math.min(1, a.p + dt / IN)
  } else if (a.p > 0) {
    a.wave += dt
    if (a.wave > WAVE) a.p = Math.max(0, a.p - dt / OUT)
  }
}

/** The clerk: flickers into being (scaling up from a line, jittering) and turns its head to the player */
function poseClerk(r: Refs, a: Anim, t: number, dt: number, run: Run) {
  const m = run.merchant
  const k = smooth((a.p - 0.4) / 0.6)
  const glitch = k > 0 && k < 1
  r.clerk.visible = k > 0 && (!glitch || Math.sin(t * 70 + a.visit) > -0.35)
  r.clerk.scale.set(1, Math.max(k, 0.001), 1)
  r.clerk.position.set(glitch ? Math.sin(t * 90) * 0.25 * (1 - k) : 0, Math.sin(t * 1.6) * 0.04, -0.35)
  const want = Math.max(-HEAD_TURN, Math.min(HEAD_TURN, wrap(Math.atan2(run.player.x - m.x, run.player.z - m.z) - a.yaw)))
  r.head.rotation.y += wrap(want - r.head.rotation.y) * Math.min(1, dt * 6)
  r.eyes.scale.y = (t / 3.5) % 1 > 0.97 ? 0.1 : 1
  const waving = !m.here && a.p >= 1
  if (waving) r.arm.rotation.set(0, 0, -2.4 + Math.sin(t * 14) * 0.35)
  else r.arm.rotation.set(-0.9, 0, 0.1)
}

/** One frame of the dealer: where it stands, the stall unfolding, the clerk, the beam and ring, the light */
function pose(r: Refs, a: Anim, t: number, dt: number, run: Run, rig: { beam: THREE.ShaderMaterial; ring: THREE.MeshBasicMaterial }) {
  const m = run.merchant
  if (a.run !== run) Object.assign(a, { run, p: 0, wave: 0, visit: m.visit })
  advance(a, m.here, dt)
  r.root.visible = a.p > 0
  if (!r.root.visible) return void (r.light.intensity = 0)
  r.root.position.set(m.x, heightAt(m.x, m.z), m.z)
  // Each visit the stall turns to face where the player stood when it arrived
  if (a.visit !== m.visit) Object.assign(a, { visit: m.visit, yaw: Math.atan2(run.player.x - m.x, run.player.z - m.z) })
  r.stall.rotation.y = a.yaw
  const fold = smooth(a.p / 0.5)
  r.stall.scale.set(0.3 + 0.7 * fold, Math.max(fold, 0.001), 0.3 + 0.7 * fold)
  poseClerk(r, a, t, dt, run)
  r.cursor.visible = (t * 1.2) % 1 < 0.6
  r.holo.rotation.y = t * 1.5
  const flash = Math.sin(Math.PI * a.p)
  rig.beam.uniforms.uTime.value = t
  rig.beam.uniforms.uA.value = flash
  r.ring.scale.setScalar(0.3 + 2.7 * a.p)
  rig.ring.opacity = flash * 0.8
  r.light.position.set(m.x, r.root.position.y + 2.1, m.z)
  r.light.intensity = 7 * fold * (0.9 + 0.1 * Math.sin(t * 9))
}

/** The stall and its clerk, local +z towards the customer */
function Stall({ set }: { set: Setter }) {
  return (
    <group ref={set('stall')}>
      <mesh geometry={GEO.counter} material={MAT.dark} position={[0, 0.5, 0.35]} />
      <mesh geometry={GEO.trim} material={MAT.screen} position={[0, 1.02, 0.35]} />
      <mesh geometry={GEO.post} material={MAT.dark} position={[-1.1, 1.25, -0.45]} />
      <mesh geometry={GEO.post} material={MAT.dark} position={[1.1, 1.25, -0.45]} />
      <mesh geometry={GEO.wall} material={MAT.dark} position={[0, 1, -0.85]} />
      <mesh geometry={GEO.screens} material={MAT.screen} position={[0, 1.5, -0.81]} />
      <mesh geometry={GEO.awning} material={MAT.cloth} position={[0, 2.5, 0]} rotation-x={0.25} />
      <mesh geometry={GEO.valance} material={MAT.neon} position={[0, 2.29, 0.82]} />
      <mesh geometry={GEO.plate} material={MAT.dark} position={[0, 3.05, -0.5]} />
      <mesh geometry={GEO.chevron} material={MAT.neon} position={[-0.3, 3.09, -0.46]} rotation-z={-0.6} />
      <mesh geometry={GEO.chevron} material={MAT.neon} position={[-0.3, 3.01, -0.46]} rotation-z={0.6} />
      <mesh ref={set('cursor')} geometry={GEO.cursor} material={MAT.neon} position={[0.1, 2.96, -0.46]} />
      <mesh geometry={GEO.crate} material={MAT.cloth} position={[-0.75, 1.16, 0.35]} />
      <mesh geometry={GEO.crate} material={MAT.cloth} position={[0.8, 1.16, 0.4]} rotation-y={0.4} />
      <mesh ref={set('holo')} geometry={GEO.holo} material={MAT.neon} position={[0.1, 1.4, 0.4]} />
      <group ref={set('clerk')} position={[0, 0, -0.35]}>
        <mesh geometry={GEO.robe} material={MAT.cloth} position={[0, 0.62, 0]} />
        <group ref={set('head')} position={[0, 1.5, 0]}>
          <mesh geometry={GEO.hood} material={MAT.cloth} scale={[1, 1.1, 1]} />
          <mesh geometry={GEO.peak} material={MAT.cloth} position={[0, 0.27, -0.04]} rotation-x={-0.3} />
          <mesh geometry={GEO.face} material={MAT.black} position={[0, -0.01, 0.1]} />
          <group ref={set('eyes')} position={[0, 0, 0.23]}>
            <mesh geometry={GEO.eye} material={MAT.eyes} position={[-0.06, 0, 0]} />
            <mesh geometry={GEO.eye} material={MAT.eyes} position={[0.06, 0, 0]} />
          </group>
        </group>
        <mesh geometry={GEO.arm} material={MAT.cloth} position={[-0.3, 1.1, 0.12]} rotation-x={-0.9} />
        <group ref={set('arm')} position={[0.3, 1.3, 0]}>
          <mesh geometry={GEO.arm} material={MAT.cloth} position={[0, -0.25, 0]} />
        </group>
      </group>
    </group>
  )
}

/**
 * The travelling dealer: a hooded clerk at a neon stall. It materialises in a scanline column and a ring of light,
 * and on leaving waves, glitches out and the stall folds away. About twenty small meshes and one dim light that stays
 * in the scene (at intensity 0 while the dealer is away), so no shader ever recompiles when it comes and goes.
 */
export function Merchant({ run }: { run: React.RefObject<Run> }) {
  const rig = useRef<Partial<Refs>>({})
  const set: Setter = (k) => (o) => void (rig.current[k] = o ?? undefined)
  const anim = useRef<Anim>({ p: 0, wave: 0, visit: 0, yaw: 0, run: null })
  const beam = useMemo(() => beamMaterial(PAL.neon), [])
  const ring = useMemo(() => new THREE.MeshBasicMaterial({ color: PAL.neon, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }), [])

  useFrame(({ clock }, dt) => {
    const r = rig.current
    if (!(r.root && r.stall && r.clerk && r.head && r.eyes && r.arm && r.cursor && r.holo && r.ring && r.light)) return
    pose(r as Refs, anim.current, clock.elapsedTime, Math.min(dt, 0.05), run.current, { beam, ring })
  })

  return (
    <>
      <pointLight ref={set('light')} color={PAL.neon} intensity={0} distance={10} decay={2} />
      <group ref={set('root')} visible={false}>
        <Stall set={set} />
        <mesh geometry={GEO.beam} material={beam} position={[0, 2.5, 0]} />
        <mesh ref={set('ring')} geometry={GEO.ring} material={ring} rotation-x={-Math.PI / 2} position={[0, 0.06, 0]} />
      </group>
    </>
  )
}

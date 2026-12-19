'use client'

import React, { useEffect, useMemo, useRef } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import * as THREE from 'three'
import { solid } from '../../room/Solid'
import { sceneStore, useSceneStore } from '../../sceneStore'
import { Touchable } from '../../touch/Touchable'
import type { Touch } from '../../touch/touches'
import { useSolids } from '../colliders'
import { useLamp } from '../lamps'
import { LAUNCH, PAD, cueSheet, padGround, rumble, trip } from '../voyage'
import { hushWorld } from '../worldAudio'
import { NOZZLE, PORTHOLE, flameMaterial, padParts, rocketParts } from './launchpadParts'

const Pad = solid(padParts, { roughness: 0.8 })
export const RocketHull = solid(rocketParts, { roughness: 0.35, bump: 0.05 })

const GROUND = padGround()
/** The rocket stands on the slab, which is half a metre thick */
const SLAB = 0.33
const LAMP = { at: [PAD.x + 2.6, GROUND + 7, PAD.z] as [number, number, number], color: '#e4f1ff', intensity: 16, distance: 26 }
const BLOCKS = [{ x: PAD.x, z: PAD.z, r: 1.4 }, { x: PAD.x + 3.4, z: PAD.z, r: 1 }]

const CONE = new THREE.ConeGeometry(0.62, 6, 24, 1, true).rotateX(Math.PI).translate(0, NOZZLE - 3, 0)
const GLOW = new THREE.CircleGeometry(0.34, 24)

/** The hull, its lit porthole and the flame under it, which burns at `thrust.uThrust` */
export function Rocket({ flame }: { flame: THREE.ShaderMaterial }) {
  return (
    <>
      <RocketHull />
      <mesh geometry={GLOW} position={[PORTHOLE[0], PORTHOLE[1], PORTHOLE[2] + 0.03]}>
        <meshBasicMaterial color="#7dffb0" toneMapped={false} />
      </mesh>
      <mesh geometry={CONE} material={flame} renderOrder={4} frustumCulled={false} />
    </>
  )
}

const SMOKE = 56
const PUFF = new THREE.IcosahedronGeometry(1, 1)
type Puff = { x: number; y: number; z: number; vx: number; vy: number; vz: number; age: number }

/** Grey clouds rolling out across the pad while the engine burns low over it */
function Smoke({ flame, rocket }: { flame: THREE.ShaderMaterial; rocket: React.RefObject<THREE.Group | null> }) {
  const mesh = useRef<THREE.InstancedMesh>(null)
  const puffs = useRef<Puff[]>([])
  const m = useMemo(() => new THREE.Matrix4(), [])
  useFrame((_, frame) => {
    const smoke = mesh.current
    const all = puffs.current
    if (!smoke) return
    const dt = Math.min(frame, 0.05)
    const thrust = flame.uniforms.uThrust.value
    if (thrust > 0.2 && (rocket.current?.position.y ?? 0) < 40 && Math.random() < thrust * 0.9) {
      const a = Math.random() * Math.PI * 2
      const speed = 3 + Math.random() * 5
      const puff = { x: 0, y: 0.6, z: 0, vx: Math.cos(a) * speed, vy: 0.4 + Math.random() * 1.6, vz: Math.sin(a) * speed, age: 0 }
      if (all.length < SMOKE) all.push(puff)
      else Object.assign(all.reduce((old, p) => (p.age > old.age ? p : old)), puff)
    }
    all.forEach((p, i) => {
      p.age += dt
      p.x += p.vx * dt
      p.y += p.vy * dt
      p.z += p.vz * dt
      p.vx *= 1 - dt * 0.6
      p.vz *= 1 - dt * 0.6
      const size = p.age > 9 ? 0 : (1 + p.age * 0.9) * Math.min(1, (9 - p.age) / 2)
      m.makeScale(size, size * 0.7, size).setPosition(p.x, p.y + size * 0.4, p.z)
      smoke.setMatrixAt(i, m)
    })
    smoke.count = all.length
    smoke.instanceMatrix.needsUpdate = true
  })
  return (
    <instancedMesh ref={mesh} args={[PUFF, undefined, SMOKE]} frustumCulled={false}>
      <meshStandardMaterial color="#b4bcc6" roughness={1} transparent opacity={0.5} depthWrite={false} />
    </instancedMesh>
  )
}

/** How hard the engine burns, 0..1: the flame's own uniform. One rocket here, so one. */
const THRUST = { value: 0 }
const AIM = new THREE.Vector3()
const STAND = new THREE.Vector3(PAD.x + 15, 0, PAD.z + 13)
const TOP = new THREE.Vector3()

/** Height of the rocket after lift-off: slow off the pad, then fast */
const climb = (s: number) => (s <= 0 ? 0 : 2 * s * s + 0.8 * s * s * s)

const LAUNCH_CUES: Parameters<typeof cueSheet>[0] = [
  [0, 'TAP-1 · pilot: Tómas Ari Pálsson'],
  [1.2, 'T-3'],
  [2.2, 'T-2'],
  [3.2, 'T-1'],
  [LAUNCH.ignition, 'Ignition'],
  [LAUNCH.liftoff, 'Lift-off'],
  [LAUNCH.ride, 'Goodbye, Iceland'],
  [LAUNCH.dark - 2, null],
]

/** Flies the camera through the countdown and the climb, then hands over to space */
function useLaunch() {
  const rocket = useRef<THREE.Group>(null)
  const flame = useMemo(() => flameMaterial(THRUST), [])
  const launching = useSceneStore((s) => s.voyage === 'launch')
  const clock = useRef({ t: 0, lens: 0, cues: cueSheet([]), quiet: () => {} })
  const get = useThree((s) => s.get)
  useEffect(() => {
    if (!launching) return
    const c = clock.current
    const hull = rocket.current
    const view = get().camera as THREE.PerspectiveCamera
    Object.assign(c, { t: 0, lens: view.fov, cues: cueSheet(LAUNCH_CUES), quiet: () => {} })
    STAND.y = padGround() + 1.7
    return () => {
      c.quiet()
      view.fov = c.lens
      view.updateProjectionMatrix()
      hull?.position.setY(SLAB)
      THRUST.value = 0
    }
  }, [launching, get, rocket, flame])

  useFrame(({ camera }, frame) => {
    const r = rocket.current
    const c = clock.current
    const dt = Math.min(frame, 0.05)
    if (!launching || !r) return
    const before = c.t
    c.t += dt
    c.cues(c.t)
    if (before < LAUNCH.ignition && c.t >= LAUNCH.ignition) c.quiet = rumble(LAUNCH.dark - LAUNCH.ignition)
    THRUST.value = THREE.MathUtils.clamp((c.t - LAUNCH.ignition) / 1.2, 0, 1)
    const up = climb(c.t - LAUNCH.liftoff)
    r.position.y = SLAB + up
    const top = TOP.set(PAD.x, GROUND + r.position.y, PAD.z)
    const shake = THRUST.value * 0.06 / (1 + up * 0.05)
    if (c.t < LAUNCH.ride) {
      camera.position.copy(STAND)
      camera.lookAt(AIM.copy(top).setY(top.y + 5))
    } else {
      // Riding up beside the nose, looking down the hull at the world falling away
      camera.position.set(top.x + 2.6, top.y + 12.5, top.z + 3.4)
      camera.lookAt(AIM.set(top.x - 0.4, top.y - 40, top.z - 1))
    }
    camera.position.x += (Math.random() - 0.5) * shake
    camera.position.y += (Math.random() - 0.5) * shake
    const lens = camera as THREE.PerspectiveCamera
    lens.fov = c.lens + Math.min(18, up * 0.04)
    lens.updateProjectionMatrix()
    if (before < LAUNCH.dark && c.t >= LAUNCH.dark) {
      sceneStore.setState({ travelling: true })
      hushWorld(true)
      setTimeout(() => sceneStore.setState({ voyage: 'space' }), 500)
    }
  })
  return { rocket, flame }
}

/** TAP-1 on its pad, west of the cabin. Touch it to fly to the moon. */
export function Launchpad() {
  const { rocket, flame } = useLaunch()
  const flying = useSceneStore((s) => s.voyage !== null)
  const get = useThree((s) => s.get)
  useLamp(LAMP)
  useSolids(BLOCKS)
  useEffect(() => () => flame.dispose(), [flame])
  useEffect(() => {
    trip.camera = get().camera
    return () => {
      trip.camera = null
    }
  }, [get])

  const touch = useMemo<Touch>(() => ({
    label: 'TAP-1 · fly to the moon',
    fx: 'whoosh',
    act: () => sceneStore.setState({ voyage: 'launch' }),
  }), [])

  return (
    <group position={[PAD.x, GROUND, PAD.z]}>
      <Pad />
      <Smoke flame={flame} rocket={rocket} />
      <group ref={rocket} position={[0, SLAB, 0]}>
        {flying ? <Rocket flame={flame} /> : (
          <Touchable touch={touch}>
            <Rocket flame={flame} />
          </Touchable>
        )}
      </group>
    </group>
  )
}

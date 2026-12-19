'use client'

import React, { useEffect, useMemo, useRef } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import * as THREE from 'three'
import { sceneStore } from '../../sceneStore'
import { Rocket } from '../places/Launchpad'
import { flameMaterial } from '../places/launchpadParts'
import { cueSheet, drone, type Cue } from '../voyage'
import { AHEAD, EARTH, FLAG, FLIGHT, LANDING, MONUMENT, MOON, UP, constellation, flagTexture, monumentTexture, onMoon, skyward } from './spaceLayout'
import { earthMaterial, haloMaterial, moonMaterial, starMaterial } from './spaceShaders'

/** Seconds into space */
const AT = { cruise: 7, descend: 14, down: 18 } as const
const CUES: Cue[] = [
  [0.8, 'Earth. The green light is the cabin.'],
  [AT.cruise, '384,400 km to the moon'],
  [AT.descend + 1, 'Touchdown'],
  [AT.down + 2, 'Somebody got here first'],
  [AT.down + 8, 'Tómas Ari Pálsson · creator of this world'],
  [AT.down + 15, 'Look up'],
  [AT.down + 22, null],
]

/** Where the name hangs in the sky, seen from the landing site: left of the Earth and higher */
const NAME = skyward(-0.42, 0.62)
const SKY = 1300

/** A thousands-strong field of stars, plus TÓMAS joined in green; it moves with the camera, so it stays at infinity */
function Stars({ field }: { field: React.RefObject<THREE.Group | null> }) {
  const { points, lines } = useMemo(() => {
    const name = constellation(NAME, SKY, 0.012)
    const count = 2600 + name.stars.length
    const position = new Float32Array(count * 3)
    const size = new Float32Array(count)
    const color = new Float32Array(count * 3)
    const v = new THREE.Vector3()
    for (let i = 0; i < count; i++) {
      const mine = i >= 2600
      if (mine) v.copy(name.stars[i - 2600])
      else v.randomDirection().multiplyScalar(SKY)
      v.toArray(position, i * 3)
      const warmth = Math.random()
      size[i] = mine ? 7 : 1 + Math.random() ** 3 * 3.2
      ;(mine ? [0.75, 1, 0.85] : [0.85 + warmth * 0.15, 0.88, 1 - warmth * 0.2]).forEach((c, k) => (color[i * 3 + k] = c * (mine ? 1.4 : 0.5 + Math.random() * 0.6)))
    }
    const geometry = new THREE.BufferGeometry()
    geometry.setAttribute('position', new THREE.BufferAttribute(position, 3))
    geometry.setAttribute('aSize', new THREE.BufferAttribute(size, 1))
    geometry.setAttribute('aColor', new THREE.BufferAttribute(color, 3))
    return { points: geometry, lines: new THREE.BufferGeometry().setFromPoints(name.lines) }
  }, [])
  const material = useMemo(starMaterial, [])
  return (
    <group ref={field}>
      <points geometry={points} material={material} frustumCulled={false} />
      <lineSegments geometry={lines} frustumCulled={false}>
        <lineBasicMaterial color="#22c55e" transparent opacity={0.4} depthWrite={false} blending={THREE.AdditiveBlending} toneMapped={false} />
      </lineSegments>
    </group>
  )
}

/** Stands a thing upright on the moon at a spot, turned to face along `ahead` */
function upright(object: THREE.Object3D, at: THREE.Vector3, up: THREE.Vector3, face: THREE.Vector3) {
  object.position.copy(at)
  const z = face.clone().addScaledVector(up, -face.dot(up)).normalize()
  object.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(new THREE.Vector3().crossVectors(up, z), up, z))
}

/** The black slab with its terminal face, and the flag beside it */
function Monument() {
  const slab = useRef<THREE.Group>(null)
  const flag = useRef<THREE.Group>(null)
  const [face, cloth] = useMemo(() => [monumentTexture(), flagTexture()], [])
  useEffect(() => {
    // Both face away from the Earth, towards where the visitor stands
    const back = AHEAD.clone().negate()
    if (slab.current) upright(slab.current, MONUMENT.at, MONUMENT.up, back)
    if (flag.current) upright(flag.current, FLAG.at, FLAG.up, back)
    return () => [face, cloth].forEach((t) => t.dispose())
  }, [face, cloth])
  return (
    <>
      <group ref={slab}>
        <mesh position={[0, 1.6, 0]}>
          <boxGeometry args={[1.5, 3.4, 0.28]} />
          <meshStandardMaterial color="#1a1d22" metalness={0.7} roughness={0.32} />
        </mesh>
        <mesh position={[0, 1.65, 0.141]}>
          <planeGeometry args={[1.3, 2.6]} />
          <meshBasicMaterial map={face} toneMapped={false} />
        </mesh>
      </group>
      <group ref={flag}>
        <mesh position={[0, 1.2, 0]}>
          <cylinderGeometry args={[0.025, 0.025, 2.4, 8]} />
          <meshStandardMaterial color="#c9ced4" metalness={0.9} roughness={0.3} />
        </mesh>
        <mesh position={[0.6, 2.05, 0]}>
          <planeGeometry args={[1.15, 0.72]} />
          <meshBasicMaterial map={cloth} side={THREE.DoubleSide} toneMapped={false} />
        </mesh>
      </group>
    </>
  )
}

/** How hard the engine burns, 0..1: the flame's own uniform. One rocket here, so one. */
const THRUST = { value: 0 }
const LOOK = new THREE.Vector3()
const HEADING = new THREE.Vector3()
const BASE = new THREE.Vector3(0, 1, 0)
const ease = (x: number) => x * x * (3 - 2 * x)

/** The rocket along its way: out from Earth, across, then straight down onto the moon. Returns its thrust. */
function fly(rocket: THREE.Object3D, t: number): number {
  if (t < AT.descend) {
    const s = t < AT.cruise ? 0.12 * (t / AT.cruise) : 0.12 + 0.88 * ease((t - AT.cruise) / (AT.descend - AT.cruise))
    FLIGHT.getPoint(s, rocket.position)
    rocket.quaternion.setFromUnitVectors(BASE, FLIGHT.getTangent(s, HEADING))
    return 1
  }
  const fall = Math.min(1, (t - AT.descend) / (AT.down - AT.descend))
  rocket.position.copy(LANDING.at).addScaledVector(LANDING.up, 40 * (1 - fall) ** 2)
  rocket.quaternion.setFromUnitVectors(BASE, LANDING.up)
  return fall < 1 ? 0.55 : Math.max(0, 0.55 - (t - AT.down) * 0.8)
}

/** Where the camera is for each part of the trip */
function film(camera: THREE.PerspectiveCamera, rocket: THREE.Object3D, t: number) {
  if (t < AT.cruise) {
    camera.position.copy(EARTH.at).add(LOOK.set(-50, 150, 200))
    camera.lookAt(LOOK.copy(EARTH.at).lerp(rocket.position, 0.45))
  } else if (t < AT.descend) {
    const ahead = FLIGHT.getTangent(0.12 + 0.88 * ease((t - AT.cruise) / (AT.descend - AT.cruise)), HEADING)
    camera.position.copy(rocket.position).addScaledVector(ahead, -22).add(LOOK.set(0, 6, 0))
    camera.lookAt(LOOK.copy(rocket.position).addScaledVector(ahead, 60))
  } else if (t < AT.down + 1) {
    camera.position.copy(onMoon(-6, -20, 4).at)
    camera.lookAt(LOOK.copy(rocket.position).addScaledVector(LANDING.up, 5))
  } else {
    // On foot behind the slab, drifting a little, looking up more and more until the name in the stars shows
    const k = t - AT.down
    const stand = onMoon(-1.5, Math.sin(k * 0.12) * 1.6, 1.62)
    camera.position.copy(stand.at)
    const rise = 0.04 + 0.4 * ease(Math.min(1, Math.max(0, (k - 13) / 8)))
    camera.lookAt(LOOK.copy(stand.at).add(skyward(-0.14 - 0.12 * ease(Math.min(1, k / 20)), rise)))
  }
}

/** Earth, the moon, the stars and the way between. Mounted only while the trip is out there. */
export function Space() {
  const field = useRef<THREE.Group>(null)
  const rocket = useRef<THREE.Group>(null)
  const get = useThree((s) => s.get)
  const flame = useMemo(() => flameMaterial(THRUST), [])
  const earth = useMemo(() => ({ ground: earthMaterial(), halo: haloMaterial() }), [])
  const moon = useMemo(() => moonMaterial(EARTH.at.clone().sub(MOON.at).normalize()), [])
  const clock = useRef({ t: 0, frames: 0, cues: cueSheet(CUES) })

  useEffect(() => {
    const { scene, camera } = get()
    const before = { fog: scene.fog, glow: scene.environmentIntensity }
    scene.fog = null
    scene.environmentIntensity = 0.9
    const hush = drone()
    return () => {
      scene.fog = before.fog
      scene.environmentIntensity = before.glow
      camera.up.set(0, 1, 0)
      hush()
      ;[flame, earth.ground, earth.halo, moon].forEach((m) => m.dispose())
    }
  }, [get, flame, earth, moon])

  useFrame(({ camera }, frame) => {
    const c = clock.current
    const r = rocket.current
    if (!r) return
    // A few frames to compile in the dark, then the lights come up
    if (++c.frames === 4) sceneStore.setState({ travelling: false })
    if (c.frames < 4) return
    c.t += Math.min(frame, 0.05)
    c.cues(c.t)
    THRUST.value = fly(r, c.t)
    camera.up.copy(c.t < AT.descend ? BASE : UP)
    film(camera as THREE.PerspectiveCamera, r, c.t)
    field.current?.position.copy(camera.position)
  })

  return (
    <group>
      <Stars field={field} />
      <mesh position={EARTH.at} material={earth.ground}>
        <sphereGeometry args={[EARTH.r, 128, 96]} />
      </mesh>
      <mesh position={EARTH.at} material={earth.halo}>
        <sphereGeometry args={[EARTH.r * 1.08, 96, 64]} />
      </mesh>
      <mesh position={MOON.at} material={moon}>
        <sphereGeometry args={[MOON.r, 256, 192]} />
      </mesh>
      <group ref={rocket}>
        <Rocket flame={flame} />
      </group>
      <Monument />
    </group>
  )
}

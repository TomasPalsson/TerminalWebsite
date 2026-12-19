'use client'

import React, { useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import { BURST, BURST_SPEED, HOME_SECONDS, HOME_WIDE, RING_SECONDS, RING_WIDE, SPARKS, SPARK_EVERY, SPARK_LIFE, catchFx, headPixels, ringAt, sparksDue, type Ring } from './catchFx'
import { LIGHT_GLSL } from './wispLook'

const RING_VERT = /* glsl */ `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    // Faces the eye square on, whichever way it looks
    vec4 middle = modelViewMatrix * vec4(0.0, 0.0, 0.0, 1.0);
    float size = length(modelMatrix[0].xyz);
    gl_Position = projectionMatrix * (middle + vec4(position.xy * size, 0.0, 0.0));
  }
`
/** A thin ring in the light's two colours, turning as the light's own heart does */
const RING_FRAG = /* glsl */ `
  uniform float uLevel;
  uniform float uTime;
  varying vec2 vUv;
  ${LIGHT_GLSL}
  void main() {
    // The plane is twice the ring's radius across, in units of that radius
    vec2 q = (vUv - 0.5) * 2.0;
    float r = length(q);
    float line = exp(-pow((r - 0.9) / 0.018, 2.0)) + 0.15 * exp(-pow((r - 0.87) / 0.06, 2.0));
    float arm = sin(2.0 * atan(q.y, q.x) + uTime * 1.6);
    vec3 col = mix(LIGHT_GREEN, LIGHT_VIOLET, 0.5 + 0.5 * arm);
    gl_FragColor = vec4(col * line * uLevel * 1.6, 1.0);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`

const SPARK_VERT = /* glsl */ `
  attribute float aBorn;
  attribute vec3 aDrift;
  uniform float uNow;
  uniform float uRatio;
  varying float vLevel;
  varying float vTone;
  void main() {
    float age = uNow - aBorn;
    vLevel = age < 0.0 || age > ${SPARK_LIFE.toFixed(2)} ? 0.0 : min(1.0, age / 0.08) * pow(1.0 - age / ${SPARK_LIFE.toFixed(2)}, 1.5);
    vTone = mod(float(gl_VertexID), 2.0);
    // Each drifts off the way it was thrown, slowing, and sinks a little as it fades, the way embers of the aurora would
    vec3 at = position + aDrift * (1.0 - exp(-age * 1.2)) / 1.2 - vec3(0.0, age * 0.35, 0.0);
    vec4 view = modelViewMatrix * vec4(at, 1.0);
    gl_Position = projectionMatrix * view;
    gl_PointSize = vLevel > 0.0 ? clamp(260.0 / -view.z, 3.0, 20.0) * uRatio : 0.0;
  }
`
const SPARK_FRAG = /* glsl */ `
  varying float vLevel;
  varying float vTone;
  ${LIGHT_GLSL}
  void main() {
    float d = length(gl_PointCoord - 0.5) * 2.0;
    float spot = exp(-d * d * 4.0);
    gl_FragColor = vec4(mix(LIGHT_GREEN, LIGHT_VIOLET, vTone) * spot * vLevel * 2.2, 1.0);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`

const HEAD_VERT = /* glsl */ `
  uniform float uSize;
  void main() {
    gl_Position = projectionMatrix * modelViewMatrix * vec4(0.0, 0.0, 0.0, 1.0);
    gl_PointSize = uSize;
  }
`
/** The flying light's head: a white-hot bead in a halo that turns green and violet, as its heart does */
const HEAD_FRAG = /* glsl */ `
  uniform float uLevel;
  uniform float uTime;
  ${LIGHT_GLSL}
  void main() {
    vec2 q = (gl_PointCoord - 0.5) * 2.0;
    float d = length(q);
    float arm = sin(2.0 * atan(q.y, q.x) + uTime * 3.0);
    vec3 halo = mix(LIGHT_GREEN, LIGHT_VIOLET, 0.5 + 0.5 * arm) * exp(-d * d * 5.0);
    vec3 core = vec3(0.85, 1.0, 0.9) * exp(-d * d * 40.0);
    gl_FragColor = vec4((halo * 1.4 + core * 2.5) * uLevel, 1.0);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`

const PLANE = new THREE.PlaneGeometry(2, 2)
const additive = { transparent: true, depthWrite: false, blending: THREE.AdditiveBlending } as const
/** The ring is a mark on the screen, round the catch: nothing stands in front of it */
const overAll = { ...additive, depthTest: false } as const

const ONE = new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(new Float32Array(3), 3))

/** A ring that opens round a moment of the catch: where it was caught (`home` false), or where it reached the sky */
function CatchRing({ home }: { home: boolean }) {
  const mesh = useRef<THREE.Mesh>(null)
  const ring = useMemo<Ring>(() => ({ radius: 0, level: 0 }), [])
  const material = useMemo(() => new THREE.ShaderMaterial({ vertexShader: RING_VERT, fragmentShader: RING_FRAG, uniforms: { uLevel: { value: 0 }, uTime: { value: 0 } }, ...overAll }), [])
  useFrame(({ clock, camera }) => {
    if (!mesh.current) return
    const at = home ? catchFx.home : catchFx.at
    const x = home ? catchFx.fx : catchFx.x
    const y = home ? catchFx.fy : catchFx.y
    const z = home ? catchFx.fz : catchFx.z
    const far = Math.hypot(x - camera.position.x, y - camera.position.y, z - camera.position.z)
    ringAt(clock.elapsedTime - at, far, ring, home ? HOME_SECONDS : RING_SECONDS, home ? HOME_WIDE : RING_WIDE)
    mesh.current.visible = ring.level > 0.003
    if (!mesh.current.visible) return
    mesh.current.position.set(x, y, z)
    mesh.current.scale.setScalar(ring.radius / 0.9)
    const { uniforms } = mesh.current.material as THREE.ShaderMaterial
    uniforms.uLevel.value = ring.level
    uniforms.uTime.value = clock.elapsedTime
  })
  return <mesh ref={mesh} geometry={PLANE} material={material} frustumCulled={false} raycast={() => null} renderOrder={3} />
}

/** The flying light's head, a bead that stays a few pixels wide however far it has flown, so the eye keeps it */
function CatchHead() {
  const points = useRef<THREE.Points>(null)
  const material = useMemo(() => new THREE.ShaderMaterial({ vertexShader: HEAD_VERT, fragmentShader: HEAD_FRAG, uniforms: { uSize: { value: 0 }, uLevel: { value: 0 }, uTime: { value: 0 } }, ...overAll }), [])
  useFrame(({ clock, camera, gl }) => {
    const head = points.current
    if (!head) return
    head.visible = catchFx.flying
    if (!head.visible) return
    head.position.set(catchFx.fx, catchFx.fy, catchFx.fz)
    const { uniforms } = head.material as THREE.ShaderMaterial
    uniforms.uSize.value = headPixels(head.position.distanceTo(camera.position)) * gl.getPixelRatio()
    uniforms.uLevel.value = 0.9 + 0.1 * Math.sin(clock.elapsedTime * 9)
    uniforms.uTime.value = clock.elapsedTime
  })
  return <points ref={points} geometry={ONE} material={material} frustumCulled={false} raycast={() => null} renderOrder={4} />
}

/** What a spark is written into */
const SHED_INTO = ['position', 'aDrift', 'aBorn'] as const

type Shed = { next: number; slot: number; live: number; was: boolean; home: number; x: number; y: number; z: number }

/** Puts one spark down at `x`, `y`, `z`, drifting off at `dx`, `dy`, `dz` metres a second */
function spark(trail: THREE.Points, s: Shed, now: number, x: number, y: number, z: number, dx: number, dy: number, dz: number) {
  const g = trail.geometry
  ;(g.getAttribute('position') as THREE.BufferAttribute).setXYZ(s.slot, x, y, z)
  ;(g.getAttribute('aDrift') as THREE.BufferAttribute).setXYZ(s.slot, dx, dy, dz)
  ;(g.getAttribute('aBorn') as THREE.BufferAttribute).setX(s.slot, now)
  s.slot = (s.slot + 1) % SPARKS
}

const jitter = (r: number) => (Math.random() - 0.5) * r

/** Sparks along the way the light came since the last frame, as many as were due, so a slow frame leaves no gap */
function shedAlong(trail: THREE.Points, s: Shed, now: number) {
  const n = sparksDue(now - s.next)
  if (!n) return
  for (let i = 1; i <= n; i++) {
    const k = i / n
    spark(trail, s, now, s.x + (catchFx.fx - s.x) * k + jitter(0.3), s.y + (catchFx.fy - s.y) * k + jitter(0.3), s.z + (catchFx.fz - s.z) * k + jitter(0.3), jitter(0.8), jitter(0.8), jitter(0.8))
  }
  s.next = now + SPARK_EVERY
  s.x = catchFx.fx
  s.y = catchFx.fy
  s.z = catchFx.fz
}

/** Sparks thrown out every way where the light reached the sky */
function burst(trail: THREE.Points, s: Shed, now: number) {
  for (let i = 0; i < BURST; i++) {
    // A direction on the sphere, by its height and its turn round
    const up = Math.random() * 2 - 1
    const turn = Math.random() * Math.PI * 2
    const flat = Math.sqrt(1 - up * up)
    const speed = BURST_SPEED * (0.5 + 0.5 * Math.random())
    spark(trail, s, now, catchFx.fx, catchFx.fy, catchFx.fz, Math.cos(turn) * flat * speed, up * speed, Math.sin(turn) * flat * speed)
  }
}

/** The trail of sparks a light leaves on its way home, and the burst where it arrives; each spark fades on its own */
function CatchTrail() {
  const shed = useRef<Shed>({ next: 0, slot: 0, live: 0, was: false, home: catchFx.home, x: 0, y: 0, z: 0 })
  const { geometry, material } = useMemo(() => {
    const g = new THREE.BufferGeometry()
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(SPARKS * 3), 3))
    g.setAttribute('aDrift', new THREE.BufferAttribute(new Float32Array(SPARKS * 3), 3))
    g.setAttribute('aBorn', new THREE.BufferAttribute(new Float32Array(SPARKS).fill(-1e4), 1))
    const m = new THREE.ShaderMaterial({ vertexShader: SPARK_VERT, fragmentShader: SPARK_FRAG, uniforms: { uNow: { value: 0 }, uRatio: { value: 1 } }, ...additive })
    return { geometry: g, material: m }
  }, [])
  const points = useRef<THREE.Points>(null)
  useFrame(({ clock, gl }) => {
    const now = clock.elapsedTime
    const s = shed.current
    const trail = points.current
    if (!trail) return
    const { uniforms } = trail.material as THREE.ShaderMaterial
    uniforms.uNow.value = now
    uniforms.uRatio.value = gl.getPixelRatio()
    // Just set off: the first spark is where it was caught
    if (catchFx.flying && !s.was) Object.assign(s, { x: catchFx.fx, y: catchFx.fy, z: catchFx.fz, next: now })
    s.was = catchFx.flying
    const arrived = catchFx.home !== s.home
    s.home = catchFx.home
    if (catchFx.flying) shedAlong(trail, s, now)
    if (arrived) burst(trail, s, now)
    if (catchFx.flying || arrived) {
      s.live = now + SPARK_LIFE
      for (const name of SHED_INTO) trail.geometry.getAttribute(name).needsUpdate = true
    }
    trail.visible = now < s.live
  })
  return <points ref={points} geometry={geometry} material={material} frustumCulled={false} raycast={() => null} renderOrder={3} />
}

/** What a catch leaves in the air: a ring where it was, a bright head and sparks all the way home, and a burst where it arrives */
export function CatchFx() {
  return (
    <>
      <CatchRing home={false} />
      <CatchRing home />
      <CatchHead />
      <CatchTrail />
    </>
  )
}

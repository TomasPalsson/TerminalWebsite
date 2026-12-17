'use client'

import React, { useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import { ROOM } from '../exhibits'
import { useSceneStore } from '../sceneStore'
import { QUALITY } from '../quality'
import { seededRandom } from '../random'
import { useReaction } from '../useReaction'
import { TOUCH } from '../touch/things'
import { Touchable } from '../touch/Touchable'
import { box, lathe, rod, tube, type Part } from './geometry'
import { Glow } from './Glow'
import { solid } from './Solid'

/** Stands with its back to the rear wall, between the door and the shelves, looking down the room */
export const STOVE = { x: -0.3, z: ROOM.maxZ - 0.36 } as const
const ROOM_HEIGHT = ROOM.ceilingY - ROOM.floorY

const IRON = '#1d1e20'
const IRON_LIGHT = '#2c2d30'
const BRASS = '#b08a45'
const W = 0.54
const BODY = { bottom: 0.24, height: 0.46, depth: 0.36 } as const
const FRONT = BODY.depth / 2
const MID = BODY.bottom + BODY.height / 2
const TOP = BODY.bottom + BODY.height
const GLASS = { w: 0.34, h: 0.25, y: MID + 0.02 } as const

const legs = (): Part[] =>
  [-1, 1].flatMap((x) => [-1, 1].map((z): Part => ({ shape: rod(0.014, BODY.bottom, 14, 0.024), color: IRON, at: [x * (W / 2 - 0.05), BODY.bottom / 2 + 0.02, z * (FRONT - 0.05)], turn: [z * -0.1, 0, x * 0.1] })))

/** Door frame around the glass, hinges, handle and the draught wheel */
function stoveFront(): Part[] {
  const rail = 0.045
  const { w, h, y } = GLASS
  return [
    ...[-1, 1].map((s): Part => ({ shape: box(rail, h + rail * 2, 0.03, 0.008), color: IRON_LIGHT, at: [(s * (w + rail)) / 2, y, FRONT + 0.012] })),
    ...[-1, 1].map((s): Part => ({ shape: box(w, rail, 0.03, 0.008), color: IRON_LIGHT, at: [0, y + (s * (h + rail)) / 2, FRONT + 0.012] })),
    ...[-0.08, 0.08].map((dy): Part => ({ shape: rod(0.011, 0.05, 16), color: IRON, at: [-w / 2 - rail, y + dy, FRONT + 0.02] })),
    { shape: tube([[w / 2 + 0.03, y + 0.045, FRONT + 0.025], [w / 2 + 0.034, y + 0.04, FRONT + 0.06], [w / 2 + 0.034, y - 0.04, FRONT + 0.06], [w / 2 + 0.03, y - 0.045, FRONT + 0.025]], 0.006), color: BRASS },
    { shape: rod(0.03, 0.012, 28), color: BRASS, at: [0, BODY.bottom + 0.035, FRONT + 0.008], turn: [Math.PI / 2, 0, 0] },
    { shape: rod(0.008, 0.022, 14), color: IRON, at: [0, BODY.bottom + 0.035, FRONT + 0.012], turn: [Math.PI / 2, 0, 0] },
  ]
}

function firebox(): Part[] {
  const wall = 0.02
  const side = (W - GLASS.w) / 2
  const below = GLASS.y - GLASS.h / 2 - BODY.bottom
  const above = TOP - GLASS.y - GLASS.h / 2
  return [
    { shape: box(W, BODY.height, wall), color: IRON, at: [0, MID, -FRONT] },
    ...[-1, 1].map((s): Part => ({ shape: box(wall, BODY.height, BODY.depth, 0.006), color: IRON, at: [s * (W / 2), MID, 0] })),
    ...[-1, 1].map((s): Part => ({ shape: box(side, BODY.height, wall), color: IRON, at: [s * (GLASS.w + side) / 2, MID, FRONT - 0.005] })),
    { shape: box(W, below, wall), color: IRON, at: [0, BODY.bottom + below / 2, FRONT - 0.005] },
    { shape: box(W, above, wall), color: IRON, at: [0, TOP - above / 2, FRONT - 0.005] },
    { shape: box(W, wall, BODY.depth), color: '#0c0b0a', at: [0, BODY.bottom + 0.05, 0] },
    { shape: box(W + 0.06, 0.028, BODY.depth + 0.07, 0.009), color: IRON_LIGHT, at: [0, TOP + 0.012, 0] },
    { shape: box(W + 0.03, 0.022, BODY.depth + 0.04, 0.008), color: IRON_LIGHT, at: [0, BODY.bottom, 0] },
  ]
}

/** Straight up from the back of the lid and out through the ceiling */
const flue = (): Part[] => [
  { shape: rod(0.066, ROOM_HEIGHT - TOP, 28), color: IRON, at: [0, (ROOM_HEIGHT + TOP) / 2, -0.06] },
  ...[TOP + 0.03, TOP + 0.75, TOP + 1.5].map((y): Part => ({ shape: rod(0.073, 0.035, 28), color: IRON_LIGHT, at: [0, y, -0.06] })),
  { shape: rod(0.15, 0.014, 36), color: IRON_LIGHT, at: [0, ROOM_HEIGHT - 0.008, -0.06] },
]

const Iron = solid(() => [...legs(), ...firebox(), ...stoveFront(), ...flue()], { roughness: 0.55, metalness: 0.45, bump: 0.5 })

const BARK = ['#4a3524', '#58402c', '#3d2b1e']

/** Split birch beside the stove, ends showing */
function woodpile(): Part[] {
  const random = seededRandom(0x51ab3)
  return [3, 2, 3, 2, 1].flatMap((count, row) =>
    Array.from({ length: count }, (_, i): Part[] => {
      const r = 0.034 + random() * 0.008
      const at: [number, number, number] = [0.42 + (i - (count - 1) / 2) * 0.08, 0.075 + row * 0.066, (random() - 0.5) * 0.03]
      const turn: [number, number, number] = [Math.PI / 2, random() * 3, 0]
      return [
        { shape: rod(r, 0.3, 9), color: BARK[Math.floor(random() * 3)], at, turn },
        { shape: rod(r * 0.88, 0.304, 9), color: '#c79a66', at, turn },
        { shape: rod(r * 0.3, 0.306, 8), color: '#a8794a', at, turn },
      ]
    }).flat()
  )
}

/** Slate slab, the pile, a poker, two logs on the fire and a kettle kept warm */
const Hearth = solid(() => [
  { shape: box(1.02, 0.035, 0.78, 0.008), color: '#2b3034', at: [0.1, 0.018, 0.08] },
  ...woodpile(),
  { shape: rod(0.005, 0.62, 10), color: IRON_LIGHT, at: [-0.36, 0.34, -0.1], turn: [-0.18, 0, -0.06] },
  { shape: rod(0.011, 0.1, 12), color: BRASS, at: [-0.34, 0.66, -0.158], turn: [-0.18, 0, -0.06] },
  { shape: rod(0.032, 0.3, 10), color: '#15100c', at: [0, BODY.bottom + 0.085, 0.02], turn: [0, 0.3, Math.PI / 2] },
  { shape: rod(0.028, 0.27, 10), color: '#15100c', at: [0.02, BODY.bottom + 0.125, -0.01], turn: [0, -0.5, Math.PI / 2 + 0.12] },
], { roughness: 0.85, bump: 0.6 })

const Kettle = solid(() => {
  const y = TOP + 0.026
  return [
    { shape: lathe([[0, 0], [0.072, 0], [0.084, 0.016], [0.08, 0.06], [0.055, 0.092], [0.034, 0.1], [0.03, 0.108], [0, 0.112]]), color: '#8d4a24', at: [0.14, y, 0.06] },
    { shape: rod(0.008, 0.014, 14), color: IRON, at: [0.14, y + 0.118, 0.06] },
    { shape: tube([[0.21, y + 0.035, 0.06], [0.245, y + 0.06, 0.06], [0.262, y + 0.098, 0.06]], 0.0095), color: '#8d4a24' },
    { shape: tube([[0.085, y + 0.085, 0.06], [0.09, y + 0.16, 0.06], [0.14, y + 0.182, 0.06], [0.19, y + 0.16, 0.06], [0.195, y + 0.085, 0.06]], 0.0045), color: IRON },
  ]
}, { roughness: 0.28, metalness: 0.85, bump: 0.15 })

const FLAME_VERT = /* glsl */ `
  varying vec2 vUv;
  void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }
`
/** Tongues climbing through drifting noise, over a bed of embers */
const FLAME_FRAG = /* glsl */ `
  uniform float uTime;
  uniform float uSeed;
  varying vec2 vUv;
  float hash(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
  float noise(vec2 p) {
    vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
    return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x), mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), f.x), f.y);
  }
  float fbm(vec2 p) { return noise(p) * 0.55 + noise(p * 2.1 + 7.0) * 0.28 + noise(p * 4.3 + 3.0) * 0.17; }
  void main() {
    float t = uTime * 1.25 + uSeed;
    vec2 p = vec2((vUv.x - 0.5) * 3.4, vUv.y * 1.9);
    p.x += (fbm(vec2(p.x * 1.2, p.y * 1.3 - t * 1.4)) - 0.5) * 0.9 * vUv.y;
    float tongues = fbm(vec2(p.x * 2.1 + uSeed, p.y * 1.15 - t * 1.9));
    float edge = 1.0 - pow(abs(vUv.x - 0.5) * 2.0, 2.4);
    float heat = tongues * 1.5 * edge - vUv.y * 1.12 + 0.16;
    float body = smoothstep(0.02, 0.5, heat);
    vec3 col = mix(vec3(0.75, 0.07, 0.01), vec3(1.0, 0.36, 0.05), smoothstep(0.0, 0.35, heat));
    col = mix(col, vec3(1.0, 0.66, 0.22), smoothstep(0.3, 0.8, heat));
    float ember = smoothstep(0.16, 0.0, vUv.y) * edge * (0.5 + 0.7 * noise(vec2(p.x * 9.0, t * 0.5)));
    gl_FragColor = vec4((col * body * 0.95 + vec3(1.0, 0.22, 0.03) * ember * 0.8) * step(0.001, edge), 1.0);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`

function Flames({ z, seed, flare }: { z: number; seed: number; flare: () => number }) {
  const mesh = useRef<THREE.Mesh>(null)
  const material = useRef<THREE.ShaderMaterial>(null)
  const uniforms = useMemo(() => ({ uTime: { value: 0 }, uSeed: { value: seed } }), [seed])
  useFrame(({ clock }) => {
    if (material.current) material.current.uniforms.uTime.value = clock.getElapsedTime()
    mesh.current?.scale.set(1, 1 + flare() * 0.45, 1)
  })
  return (
    <mesh ref={mesh} position={[0, GLASS.y, z]} raycast={() => null}>
      <planeGeometry args={[0.42, 0.3]} />
      <shaderMaterial ref={material} vertexShader={FLAME_VERT} fragmentShader={FLAME_FRAG} uniforms={uniforms} transparent depthWrite={false} blending={THREE.AdditiveBlending} />
    </mesh>
  )
}

/** Uneven, the way burning wood is: around 1 */
const flicker = (t: number) => 1 + Math.sin(t * 7.3) * 0.07 + Math.sin(t * 13.7 + 1) * 0.06 + Math.sin(t * 2.1) * 0.08

/** Wood stove with a fire in it: the warm end of the room */
export function Stove() {
  const fill = QUALITY[useSceneStore((s) => s.quality)].fillLights
  const light = useRef<THREE.PointLight>(null)
  const level = useRef(1)
  const stoked = useReaction('stove')
  // A new log catches fast and burns down over a few seconds
  const flare = () => Math.min(1, stoked.current * 3) * Math.exp(-Math.max(0, stoked.current - 0.5) / 2.2)
  useFrame(({ clock }) => {
    level.current = flicker(clock.getElapsedTime()) * (1 + (Number.isFinite(stoked.current) ? flare() : 0) * 1.6)
    if (light.current) light.current.intensity = 3.4 * level.current
  })
  return (
    <group position={[STOVE.x, ROOM.floorY, STOVE.z]} rotation={[0, Math.PI, 0]}>
      <Touchable touch={TOUCH.stove}>
        <Iron />
      </Touchable>
      <Hearth />
      <Touchable touch={TOUCH.kettle}>
        <Kettle />
      </Touchable>
      <Flames z={-0.04} seed={3.1} flare={flare} />
      <Flames z={0.06} seed={11.7} flare={flare} />
      <mesh position={[0, GLASS.y, FRONT + 0.006]}>
        <planeGeometry args={[GLASS.w, GLASS.h]} />
        <meshStandardMaterial color="#100804" roughness={0.12} transparent opacity={0.16} depthWrite={false} />
      </mesh>
      <Glow at={[0, 0.04, FRONT + 0.42]} size={[1.7, 1.3]} turn={[-Math.PI / 2, 0, 0]} color="#ff7a2a" level={() => 0.28 * level.current} />
      {fill && <pointLight ref={light} position={[0, MID + 0.05, FRONT + 0.3]} color="#ff8a3c" intensity={3.4} distance={4.2} decay={1.6} />}
    </group>
  )
}

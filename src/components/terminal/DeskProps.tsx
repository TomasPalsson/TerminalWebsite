'use client'

import React, { useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import { DESK_TOP_Y } from './exhibits'
import { Model } from './SceneModels'
import { useReaction } from './useReaction'
import { MODEL_TOUCH, TOUCH } from './touch/things'
import { Touchable } from './touch/Touchable'
import { DeskExtras } from './room/DeskExtras'
import { reactions } from './reactions'
import { Placed, deskProps } from './room/Dressing'
import { Scope } from './room/Screens'
import { useTouchDevice } from './useTouchDevice'
import { useEasedIntensity, useLazyShadow } from './SceneLighting'

const LAMP_POSITION: [number, number, number] = [-0.82, DESK_TOP_Y + 0.05, -0.16]
const LAMP_SCALE = 1.05
const LAMP_YAW = Math.PI + 0.55
/** Bulb centre in the lamp model's own space */
const BULB: [number, number, number] = [-0.005, 0.69, -0.18]

const BEAM_VERT = /* glsl */ `
  varying float vAlong;
  varying vec3 vNormalView;
  varying vec3 vView;
  void main() {
    vAlong = uv.y;
    vec4 mv = modelViewMatrix * vec4(position, 1.0);
    vNormalView = normalize(normalMatrix * normal);
    vView = normalize(-mv.xyz);
    gl_Position = projectionMatrix * mv;
  }
`

/** Dusty air in the lamp light: densest at the bulb, soft at the silhouette */
const BEAM_FRAG = /* glsl */ `
  uniform float uStrength;
  varying float vAlong;
  varying vec3 vNormalView;
  varying vec3 vView;
  void main() {
    float rim = pow(clamp(abs(dot(normalize(vNormalView), normalize(vView))), 0.0, 1.0), 2.2);
    float fade = pow(clamp(vAlong, 0.0, 1.0), 2.4);
    gl_FragColor = vec4(vec3(1.0, 0.74, 0.45) * rim * fade * uStrength, 1.0);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`

function Beam({ on }: { on: boolean }) {
  const material = useRef<THREE.ShaderMaterial>(null)
  const uniforms = useMemo(() => ({ uStrength: { value: 0 } }), [])
  useFrame((_, delta) => {
    if (!material.current) return
    const u = material.current.uniforms.uStrength
    u.value = THREE.MathUtils.damp(u.value, on ? 0.085 : 0, 6, delta)
  })
  return (
    <mesh position={[0, -0.36, 0]} raycast={() => null}>
      <cylinderGeometry args={[0.07, 0.36, 0.7, 48, 1, true]} />
      <shaderMaterial ref={material} vertexShader={BEAM_VERT} fragmentShader={BEAM_FRAG} uniforms={uniforms} transparent depthWrite={false} side={THREE.DoubleSide} blending={THREE.AdditiveBlending} />
    </mesh>
  )
}

/** Articulated desk lamp: the warm key light of the whole scene */
export function DeskLamp({ on }: { on: boolean }) {
  const target = useMemo(() => {
    const t = new THREE.Object3D()
    t.position.set(0.42, 0, 0.5)
    return t
  }, [])
  const key = useEasedIntensity<THREE.SpotLight>(on ? 7.5 : 0)
  useLazyShadow(key, 3)
  const spill = useEasedIntensity<THREE.PointLight>(on ? 0.32 : 0)
  const bulb = useRef<THREE.MeshStandardMaterial>(null)
  useFrame((_, delta) => {
    if (bulb.current) bulb.current.emissiveIntensity = THREE.MathUtils.damp(bulb.current.emissiveIntensity, on ? 6 : 0, 6, delta)
  })

  // Bulb position after the model's yaw and scale
  const bulbAt = useMemo(() => new THREE.Vector3(...BULB).multiplyScalar(LAMP_SCALE).applyAxisAngle(new THREE.Vector3(0, 1, 0), LAMP_YAW), [])

  return (
    <group position={LAMP_POSITION}>
      <Touchable touch={MODEL_TOUCH.lamp!}>
        <Model name="lamp" rotation={[0, LAMP_YAW, 0]} scale={LAMP_SCALE} />
      </Touchable>
      {/* Weighted foot: the model is made for a clamp, and without one it hovers */}
      <mesh position={[0, -0.04, 0]} castShadow receiveShadow>
        <cylinderGeometry args={[0.085, 0.095, 0.022, 48]} />
        <meshStandardMaterial color="#17181b" metalness={0.6} roughness={0.4} />
      </mesh>
      <mesh position={[0, -0.01, 0]} castShadow>
        <cylinderGeometry args={[0.02, 0.024, 0.06, 24]} />
        <meshStandardMaterial color="#17181b" metalness={0.6} roughness={0.4} />
      </mesh>
      <primitive object={target} />
      <group position={bulbAt}>
        <mesh>
          <sphereGeometry args={[0.034, 24, 18]} />
          <meshStandardMaterial ref={bulb} color="#fff1d8" emissive="#ffc98a" emissiveIntensity={0} />
        </mesh>
        <pointLight ref={spill} color="#ffc68c" intensity={0} distance={1.1} decay={2} />
        <spotLight
          ref={key}
          position={[0, -0.03, 0]}
          target={target}
          color="#ffc48a"
          intensity={0}
          distance={4}
          angle={0.82}
          penumbra={0.75}
          decay={1.7}
          castShadow
          shadow-mapSize-width={1024}
          shadow-mapSize-height={1024}
          shadow-camera-near={0.08}
          shadow-bias={-0.0006}
          shadow-normalBias={0.012}
          shadow-radius={5}
        />
        <Beam on={on} />
      </group>
    </group>
  )
}

/** Renders a short handwritten label onto a small square canvas */
function makeNoteTexture(lines: string[]) {
  const canvas = document.createElement('canvas')
  canvas.width = 256
  canvas.height = 256
  const ctx = canvas.getContext('2d')!
  const paper = ctx.createLinearGradient(0, 0, 0, 256)
  paper.addColorStop(0, '#d8c23c')
  paper.addColorStop(0.2, '#f0dc5c')
  paper.addColorStop(1, '#ecd650')
  ctx.fillStyle = paper
  ctx.fillRect(0, 0, 256, 256)
  ctx.fillStyle = '#2a2410'
  ctx.font = '600 58px "Winky Sans", "Comic Sans MS", cursive'
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  lines.forEach((line, i) => ctx.fillText(line, 128, 100 + i * 66))
  const texture = new THREE.CanvasTexture(canvas)
  texture.colorSpace = THREE.SRGBColorSpace
  texture.anisotropy = 8
  return texture
}

/** Sticky note with the one hint every visitor needs; its free edge curls off the desk */
function StickyNote() {
  const texture = useMemo(() => makeNoteTexture(['type', 'help ↵']), [])
  const geometry = useMemo(() => {
    const g = new THREE.PlaneGeometry(0.12, 0.12, 1, 12)
    const p = g.attributes.position as THREE.BufferAttribute
    for (let i = 0; i < p.count; i++) {
      const k = 0.5 - p.getY(i) / 0.12
      p.setZ(i, 0.01 * k * k * k)
    }
    g.computeVertexNormals()
    return g
  }, [])
  return (
    <Touchable touch={TOUCH.note} at={[-0.44, DESK_TOP_Y + 0.0045, 0.62]}>
      <mesh geometry={geometry} rotation={[-Math.PI / 2, 0, 0.22]} castShadow receiveShadow>
        <meshStandardMaterial map={texture} color="#a89a86" roughness={0.9} side={THREE.DoubleSide} />
      </mesh>
    </Touchable>
  )
}

const STEAM_FRAG = /* glsl */ `
  uniform float uTime;
  varying vec2 vUv;
  precision highp int;
  // Hashes the exact bits: arithmetic hashes round differently on either side of a cell and tear the steam
  float hash(vec2 p) {
    uvec2 q = floatBitsToUint(p) * uvec2(1597334673u, 3812015801u);
    uint n = (q.x ^ q.y) * 1597334673u;
    n = (n ^ (n >> 15u)) * 2246822519u;
    return float((n ^ (n >> 13u)) >> 8u) / 16777216.0;
  }
  float noise(vec2 p) {
    vec2 i = floor(p); vec2 f = fract(p); f = f * f * (3.0 - 2.0 * f);
    return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x), mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), f.x), f.y);
  }
  void main() {
    vec2 uv = vUv;
    float sway = (noise(vec2(uv.y * 2.2 - uTime * 0.35, 3.0)) - 0.5) * uv.y * 0.75;
    float x = abs(uv.x - 0.5 + sway);
    float width = 0.07 + uv.y * 0.22;
    float wisps = noise(vec2(uv.x * 5.0 + sway * 5.0, uv.y * 3.6 - uTime * 0.6)) * noise(vec2(uv.x * 9.0, uv.y * 6.0 - uTime * 0.9));
    float a = smoothstep(width, 0.0, x) * smoothstep(0.0, 0.12, uv.y) * smoothstep(1.0, 0.35, uv.y) * wisps * 0.55;
    gl_FragColor = vec4(vec3(0.85, 0.9, 0.95), a);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`
const STEAM_VERT = /* glsl */ `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    // Billboard around the vertical axis only, so the steam always rises
    vec4 centre = modelViewMatrix * vec4(0.0, position.y, 0.0, 1.0);
    centre.x += position.x;
    gl_Position = projectionMatrix * centre;
  }
`

function Steam() {
  const uniforms = useMemo(() => ({ uTime: { value: 0 } }), [])
  const material = useRef<THREE.ShaderMaterial>(null)
  useFrame(({ clock }) => {
    if (material.current) material.current.uniforms.uTime.value = clock.getElapsedTime()
  })
  return (
    <mesh position={[0, 0.2, 0]} raycast={() => null} userData={{ untouchable: true }}>
      <planeGeometry args={[0.13, 0.24]} />
      <shaderMaterial ref={material} vertexShader={STEAM_VERT} fragmentShader={STEAM_FRAG} uniforms={uniforms} transparent depthWrite={false} />
    </mesh>
  )
}

/** Outer wall, rounded lip, inner wall: one closed profile spun around the axis */
const MUG_PROFILE = [
  [0, 0], [0.038, 0], [0.043, 0.004], [0.046, 0.02], [0.047, 0.094], [0.0455, 0.0975], [0.043, 0.096], [0.0425, 0.03], [0.036, 0.012], [0, 0.01],
].map(([x, y]) => new THREE.Vector2(x, y))

const MUG_HANDLE = new THREE.CatmullRomCurve3(
  Array.from({ length: 12 }, (_, i) => {
    const a = (i / 11 - 0.5) * Math.PI * 1.08
    return new THREE.Vector3(0.043 + Math.cos(a) * 0.034, 0.051 + Math.sin(a) * 0.03, 0)
  })
)

/** Height of the coffee in the mug, and how much goes in a sip */
const COFFEE = { full: 0.083, empty: 0.0125, sip: 0.018 } as const

/** Stoneware mug of coffee, still hot; the thermos refills it */
function Mug() {
  const glaze = <meshPhysicalMaterial color="#1f3d38" roughness={0.35} clearcoat={0.7} clearcoatRoughness={0.2} side={THREE.DoubleSide} />
  const coffee = useRef<THREE.Mesh>(null)
  const steam = useRef<THREE.Group>(null)
  const level = useRef<number>(COFFEE.full)
  const sips = useRef(reactions.sip)
  const poured = useReaction('pour')
  useFrame((_, delta) => {
    if (reactions.sip !== sips.current) {
      level.current = Math.max(COFFEE.empty, level.current - COFFEE.sip * (reactions.sip - sips.current))
      sips.current = reactions.sip
    }
    if (poured.current < 1.3) level.current = Math.min(COFFEE.full, level.current + delta * 0.06)
    if (!coffee.current || !steam.current) return
    coffee.current.position.y = THREE.MathUtils.damp(coffee.current.position.y, level.current, 5, delta)
    steam.current.visible = level.current > COFFEE.empty
  })
  return (
    <Touchable touch={TOUCH.mug} at={[0.76, DESK_TOP_Y, 0.48]}>
      <group rotation={[0, -0.5, 0]}>
        <mesh castShadow receiveShadow>
          <latheGeometry args={[MUG_PROFILE, 48]} />
          {glaze}
        </mesh>
        <mesh castShadow>
          <tubeGeometry args={[MUG_HANDLE, 28, 0.0065, 12, false]} />
          {glaze}
        </mesh>
        <mesh ref={coffee} position={[0, COFFEE.full, 0]} rotation={[-Math.PI / 2, 0, 0]}>
          <circleGeometry args={[0.0422, 40]} />
          <meshPhysicalMaterial color="#1c0d05" roughness={0.12} clearcoat={1} />
        </mesh>
      </group>
      <group ref={steam}>
        <Steam />
      </group>
    </Touchable>
  )
}

const FLOPPY_COLORS = ['#191a20', '#24345a', '#5a2323']

/** 3.5" disk outline with the clipped corner, extruded with a soft bevel */
function floppyGeometry() {
  const s = 0.045
  const shape = new THREE.Shape()
  shape.moveTo(-s, -s)
  shape.lineTo(s, -s)
  shape.lineTo(s, s - 0.008)
  shape.lineTo(s - 0.008, s)
  shape.lineTo(-s, s)
  shape.closePath()
  const g = new THREE.ExtrudeGeometry(shape, { depth: 0.0026, bevelEnabled: true, bevelSize: 0.0006, bevelThickness: 0.0005, bevelSegments: 2 })
  g.rotateX(-Math.PI / 2)
  return g
}

/** Three 3.5" floppies stacked with a bit of slop */
function Floppies() {
  const shell = useMemo(() => floppyGeometry(), [])
  return (
    <Touchable touch={TOUCH.floppies} at={[0.5, DESK_TOP_Y + 0.001, 0.24]}>
      {FLOPPY_COLORS.map((color, i) => (
        <group key={color} position={[i * 0.006, i * 0.0042, 0]} rotation={[0, (i - 1) * 0.22 + 0.2, 0]} scale={1.15}>
          <mesh geometry={shell} castShadow receiveShadow>
            <meshStandardMaterial color={color} roughness={0.55} />
          </mesh>
          <mesh position={[0, 0.0034, 0.018]} rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
            <planeGeometry args={[0.068, 0.046]} />
            <meshStandardMaterial color="#d9d2bd" roughness={0.9} />
          </mesh>
          <mesh position={[0.004, 0.0034, -0.031]} rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
            <planeGeometry args={[0.044, 0.026]} />
            <meshStandardMaterial color="#b9bec7" metalness={0.9} roughness={0.28} />
          </mesh>
        </group>
      ))}
    </Touchable>
  )
}

/** Desk clutter, toggled with `scene props` */
export function DeskProps({ lampOn }: { lampOn: boolean }) {
  const touch = useTouchDevice()
  // A fragment, so each prop is its own FloatGroup child and drifts independently when gravity is off
  return (
    <>
      <DeskLamp on={lampOn} />
      <Mug />
      <Floppies />
      <StickyNote />
      <DeskExtras />
      {deskProps(touch)}
      <Scope />
      <Placed model="camera" at={[-1.1, DESK_TOP_Y, 0.36]} turn={0.7} scale={1.15} />
      <Placed model="cassette" at={[0.8, DESK_TOP_Y, 0.2]} turn={-0.5} scale={1.1} />
      <Placed model="succulent" at={[0.62, DESK_TOP_Y + 0.234, -0.22]} turn={0.4} scale={0.95} />
    </>
  )
}

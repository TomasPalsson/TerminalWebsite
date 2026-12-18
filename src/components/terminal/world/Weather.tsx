'use client'

import React, { useMemo, useRef } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import * as THREE from 'three'
import { seededRandom } from '../random'
import { useSceneStore } from '../sceneStore'
import { SNOW_FRAG } from '../skyShaders'
import { nearestLamps } from './lamps'
import { WIND } from './places/campfireMath'
import { fireUniforms } from './places/campfireShaders'
import { SKY_TIER, showerAt } from './skyLife'
import { skyNow } from './skyStep'
import { DUST_FRAG, DUST_VERT, FALL_VERT, SHEET_FRAG, SHEET_VERT } from './weatherShaders'
import { worldUniforms } from './worldUniforms'

/** Flakes on a quiet night; a shower brings `SKY_TIER.flurry` times as many */
export const FLAKES = { high: 2600, medium: 1800, low: 1000, minimal: 400 } as const
const BOX = new THREE.Vector3(26, 13, 26)
const DUST_BOX = new THREE.Vector3(8, 5, 8)

/** Keeps flakes one size whatever the window's */
const flakeScale = { value: 1 }
/** Metres the flakes have drifted and fallen beyond their steady pace: wind and showers hurry them */
const run = { value: new THREE.Vector2() }

/** Points scattered through a box by four numbers each, and ranked so that some can be left out */
function scatter(count: number, seed: number): THREE.BufferGeometry {
  const random = seededRandom(seed)
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(count * 3), 3))
  g.setAttribute('aSeed', new THREE.BufferAttribute(Float32Array.from({ length: count * 4 }, random), 4))
  g.setAttribute('aRank', new THREE.BufferAttribute(Float32Array.from({ length: count }, (_, i) => (i + 0.5) / count), 1))
  return g
}

function Flakes() {
  const quality = useSceneStore((s) => s.quality)
  const { flurry } = SKY_TIER[quality]
  const geometry = useMemo(() => scatter(Math.round(FLAKES[quality] * flurry), 91), [quality, flurry])
  const material = useMemo(() => {
    const { uTime, uWeather } = worldUniforms
    return new THREE.ShaderMaterial({ vertexShader: FALL_VERT, fragmentShader: SNOW_FRAG, uniforms: { uTime, uWeather, uBox: { value: BOX }, uPixelRatio: flakeScale, uRun: run, uBase: { value: 1 / flurry } }, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending })
  }, [flurry])
  return <points geometry={geometry} material={material} frustumCulled={false} raycast={() => null} />
}

/** The shower from afar: sheets of falling snow before, in and behind its middle */
function Sheets() {
  const count = SKY_TIER[useSceneStore((s) => s.quality)].sheets
  const group = useRef<THREE.Group>(null)
  const sheets = useMemo(() => {
    const geometry = new THREE.PlaneGeometry(1, 1)
    const { uTime, uThrift, uWeather, uAuroraTint } = worldUniforms
    return Array.from({ length: count }, (_, i) => {
      const uniforms = { uTime, uThrift, uWeather, uAuroraTint, uOff: { value: count > 1 ? (i / (count - 1) - 0.5) * 170 : 0 } }
      return { geometry, material: new THREE.ShaderMaterial({ vertexShader: SHEET_VERT, fragmentShader: SHEET_FRAG, uniforms, transparent: true, depthWrite: false, side: THREE.DoubleSide }) }
    })
  }, [count])
  useFrame(() => {
    if (group.current) group.current.visible = worldUniforms.uWeather.value.y > 0.01
  })
  return (
    <group ref={group} visible={false}>
      {sheets.map((sheet, i) => (
        <mesh key={i} geometry={sheet.geometry} material={sheet.material} frustumCulled={false} renderOrder={3} raycast={() => null} />
      ))}
    </group>
  )
}

const lit = { at: Array.from({ length: 3 }, () => new THREE.Vector4()), tint: Array.from({ length: 3 }, () => new THREE.Color()) }
/** Frames between looks for the nearest lamps */
const LOOK_EVERY = 12

/** Ice crystals glittering in still air (weatherShaders.ts) */
function DiamondDust() {
  const count = SKY_TIER[useSceneStore((s) => s.quality)].dust
  const points = useRef<THREE.Points>(null)
  const frames = useRef(0)
  const geometry = useMemo(() => scatter(count, 47), [count])
  const material = useMemo(() => {
    const { uTime, uWeather } = worldUniforms
    return new THREE.ShaderMaterial({ vertexShader: DUST_VERT, fragmentShader: DUST_FRAG, uniforms: { uTime, uWeather, uBox: { value: DUST_BOX }, uPixelRatio: flakeScale, uLampAt: { value: lit.at }, uLampTint: { value: lit.tint } }, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending })
  }, [])
  useFrame(({ camera }) => {
    const on = worldUniforms.uWeather.value.w > 0.01
    if (points.current) points.current.visible = on
    frames.current += 1
    if (!on || frames.current % LOOK_EVERY !== 1) return
    const near = nearestLamps(camera.position, 3)
    lit.at.forEach((at, i) => {
      const lamp = near[i]
      if (!lamp) return at.set(0, -1e4, 0, 0)
      at.set(lamp.at[0], lamp.at[1], lamp.at[2], (lamp.level?.() ?? 1) * THREE.MathUtils.clamp(lamp.intensity / 3, 0.3, 2.5))
      lit.tint[i].set(lamp.color)
    })
  })
  if (count === 0) return null
  return <points ref={points} geometry={geometry} material={material} frustumCulled={false} visible={false} raycast={() => null} />
}

/** Fog draws in while a shower stands over the visitor, and the fire leans with the gusts */
function useWeatherOnTheGround() {
  const get = useThree((s) => s.get)
  const clear = useRef<{ near: number; far: number } | null>(null)
  const dpr = useThree((s) => s.viewport.dpr)
  const height = useThree((s) => s.size.height)
  useFrame(({ camera }, delta) => {
    flakeScale.value = (dpr * height) / 800
    const { weather } = skyNow
    const here = showerAt(weather, camera.position.x, camera.position.z)
    run.value.x += delta * ((weather.wind - 1) * 0.6 + here * 2.4)
    run.value.y += delta * here * 1.1
    const gust = 0.6 + 0.4 * weather.wind
    fireUniforms.uWind.value.set(WIND[0] * gust, WIND[1] * gust)
    const fog = get().scene.fog as THREE.Fog | null
    if (!fog) return
    clear.current ??= { near: fog.near, far: fog.far }
    fog.near = THREE.MathUtils.lerp(clear.current.near, 8, here)
    fog.far = THREE.MathUtils.lerp(clear.current.far, 95, here)
  })
}

/** Snow in the air: the flakes that always fall, the showers that pass, and ice dust on still nights */
export function Snowfall() {
  useWeatherOnTheGround()
  return (
    <>
      <Flakes />
      <Sheets />
      <DiamondDust />
    </>
  )
}

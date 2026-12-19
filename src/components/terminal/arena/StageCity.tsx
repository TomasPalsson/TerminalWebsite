'use client'

import React, { useLayoutEffect, useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import {
  beamFragment, beamVertex, holoFragment, holoVertex, standFragment, standVertex, towerFragment, towerVertex,
} from './cityShaders'
import { clock, glow, seeded } from './stageShared'

const TOWERS = 150
const STAND_RADII = [47, 52, 57, 62]
const STAND_TOPS = [4, 8.5, 13, 17.5]
const UP = new THREE.Vector3(0, 1, 0)

/** Skyscrapers in a ring beyond the stands, each its own colour; the sector behind the sun stays low */
export function Towers() {
  const mesh = useRef<THREE.InstancedMesh>(null)
  const material = useMemo(
    () => new THREE.ShaderMaterial({ vertexShader: towerVertex, fragmentShader: towerFragment, uniforms: { uTime: clock }, fog: false }),
    [],
  )
  const geometry = useMemo(() => new THREE.BoxGeometry(1, 1, 1).translate(0, 0.5, 0), [])
  useLayoutEffect(() => {
    const m = mesh.current
    if (!m) return
    const rand = seeded(7)
    const at = new THREE.Matrix4()
    for (let i = 0; i < TOWERS; i++) {
      const far = i >= 90
      const a = (i / TOWERS) * Math.PI * 2 + rand() * 0.06
      const d = far ? 140 + rand() * 60 : 76 + rand() * 50
      const behindSun = Math.cos(a + Math.PI / 2) > 0.9
      const h = behindSun && !far ? 8 + rand() * 18 : (far ? 60 : 30) + rand() * (far ? 90 : 90)
      at.compose(
        new THREE.Vector3(Math.cos(a) * d, 0, Math.sin(a) * d),
        new THREE.Quaternion().setFromAxisAngle(UP, rand() * Math.PI),
        new THREE.Vector3(6 + rand() * 10, h, 6 + rand() * 10),
      )
      m.setMatrixAt(i, at)
    }
    m.instanceMatrix.needsUpdate = true
  }, [])
  return <instancedMesh ref={mesh} args={[geometry, material, TOWERS]} frustumCulled={false} />
}

/** The coliseum: four stepped rings of stands, one merged mesh */
export function Stands() {
  const geometry = useMemo(() => {
    const tiers = STAND_RADII.map((r, i) => {
      const g = new THREE.CylinderGeometry(r, r, STAND_TOPS[i], 128, 1, true).translate(0, STAND_TOPS[i] / 2, 0)
      g.setAttribute('aTier', new THREE.BufferAttribute(new Float32Array(g.attributes.position.count).fill(i), 1))
      return g
    })
    return mergeGeometries(tiers)
  }, [])
  const material = useMemo(
    () => new THREE.ShaderMaterial({
      vertexShader: standVertex, fragmentShader: standFragment, side: THREE.BackSide, fog: false,
      uniforms: { uTime: clock, uTop: { value: STAND_TOPS } },
    }),
    [],
  )
  return <mesh geometry={geometry} material={material} frustumCulled={false} />
}

interface HoloItem { p: [number, number, number]; s: number; hue: number; spin: number }

const RINGS: HoloItem[] = [
  { p: [0, 55, -112], s: 26, hue: 0.05, spin: 0 }, { p: [0, 55, -112], s: 20, hue: 0.25, spin: 0 },
  { p: [-95, 50, 40], s: 14, hue: 0.45, spin: 0.2 }, { p: [100, 62, 30], s: 16, hue: 0.65, spin: 0.2 },
  { p: [10, 70, 110], s: 12, hue: 0.25, spin: 0.15 },
]
const PYRAMIDS: HoloItem[] = [
  { p: [-60, 38, -85], s: 9, hue: 0.45, spin: 0.5 }, { p: [66, 44, -80], s: 11, hue: 0.05, spin: -0.4 },
  { p: [-85, 55, 0], s: 8, hue: 0.85, spin: 0.35 }, { p: [90, 35, -10], s: 7, hue: 0.25, spin: -0.5 },
]
const CUBES: HoloItem[] = [
  { p: [-30, 45, -100], s: 6, hue: 0.65, spin: 0.4 }, { p: [34, 50, -104], s: 7, hue: 0.45, spin: -0.3 },
  { p: [-70, 42, 70], s: 8, hue: 0.05, spin: 0.3 }, { p: [72, 48, 66], s: 6, hue: 0.85, spin: -0.4 },
]

function HoloSet({ geometry, items, wobble }: { geometry: THREE.BufferGeometry; items: HoloItem[]; wobble: boolean }) {
  const mesh = useRef<THREE.InstancedMesh>(null)
  const material = useMemo(
    () => glow({ vertexShader: holoVertex, fragmentShader: holoFragment, uniforms: { uTime: clock }, side: THREE.DoubleSide }),
    [],
  )
  useLayoutEffect(() => {
    mesh.current?.geometry.setAttribute('aHue', new THREE.InstancedBufferAttribute(new Float32Array(items.map((it) => it.hue)), 1))
  }, [items])
  const at = useMemo(() => ({ m: new THREE.Matrix4(), q: new THREE.Quaternion(), e: new THREE.Euler(), p: new THREE.Vector3(), s: new THREE.Vector3() }), [])
  useFrame((state) => {
    const m = mesh.current
    if (!m) return
    const t = state.clock.elapsedTime
    items.forEach((it, i) => {
      at.e.set(wobble ? Math.sin(t * 0.3 + i) * 0.25 : t * it.spin * 0.7, wobble ? Math.sin(t * 0.2 + i * 2) * 0.2 + it.spin : t * it.spin, 0)
      at.q.setFromEuler(at.e)
      at.p.set(it.p[0], it.p[1] + Math.sin(t * 0.5 + i) * 1.5, it.p[2])
      m.setMatrixAt(i, at.m.compose(at.p, at.q, at.s.setScalar(it.s)))
    })
    m.instanceMatrix.needsUpdate = true
  })
  return <instancedMesh ref={mesh} args={[geometry, material, items.length]} frustumCulled={false} />
}

/** Slowly turning rings, pyramids and cubes hanging over the coliseum; one ring frames the sun */
export function Holos() {
  const torus = useMemo(() => new THREE.TorusGeometry(1, 0.035, 8, 96), [])
  const octa = useMemo(() => new THREE.OctahedronGeometry(1).scale(1, 1.5, 1), [])
  const box = useMemo(() => new THREE.BoxGeometry(1, 1, 1), [])
  return (
    <>
      <HoloSet geometry={torus} items={RINGS} wobble />
      <HoloSet geometry={octa} items={PYRAMIDS} wobble={false} />
      <HoloSet geometry={box} items={CUBES} wobble={false} />
    </>
  )
}

/** Searchlight columns standing outside the stands, in every neon colour */
export function Beams() {
  const mesh = useRef<THREE.InstancedMesh>(null)
  const geometry = useMemo(() => new THREE.CylinderGeometry(1.6, 1.6, 170, 16, 1, true).translate(0, 85, 0), [])
  const material = useMemo(
    () => glow({ vertexShader: beamVertex, fragmentShader: beamFragment, uniforms: { uTime: clock }, side: THREE.DoubleSide }),
    [],
  )
  useLayoutEffect(() => {
    const m = mesh.current
    if (!m) return
    const hues = new Float32Array(14)
    for (let i = 0; i < 14; i++) {
      const a = (i / 14) * Math.PI * 2 + 0.2
      const d = 68 + (i % 3) * 7
      hues[i] = i * 0.2 + 0.05
      m.setMatrixAt(i, new THREE.Matrix4().makeTranslation(Math.cos(a) * d, 0, Math.sin(a) * d))
    }
    m.geometry.setAttribute('aHue', new THREE.InstancedBufferAttribute(hues, 1))
    m.instanceMatrix.needsUpdate = true
  }, [])
  return <instancedMesh ref={mesh} args={[geometry, material, 14]} frustumCulled={false} />
}

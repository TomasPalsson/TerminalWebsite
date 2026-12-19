'use client'

import React, { useEffect, useLayoutEffect, useMemo, useRef } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import * as THREE from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import {
  floorFragment, floorVertex, moteFragment, moteVertex, padFragment, padVertex, skyFragment, skyVertex, wallFragment, wallVertex,
} from './stageShaders'
import { buildFloor, setFloorHeights } from './floorMesh'
import { terrain } from './terrain'
import { Beams, Holos, Stands, Towers } from './StageCity'
import { clock, glow, seeded } from './stageShared'
import { ARENA } from './types'

const FOG = { color: '#1a0a33', near: 40, far: 150 }
const MOTES = 420
const radius = { value: ARENA.radius }

/** Black, fog and a long view for the run; the room's own back on leaving */
function useArenaView() {
  const get = useThree((s) => s.get)
  useEffect(() => {
    const { scene, camera } = get()
    const lens = camera as THREE.PerspectiveCamera
    const before = { fog: scene.fog, background: scene.background, far: lens.far }
    scene.fog = new THREE.Fog(FOG.color, FOG.near, FOG.far)
    scene.background = new THREE.Color(FOG.color)
    lens.far = 260
    lens.updateProjectionMatrix()
    return () => {
      scene.fog = before.fog
      scene.background = before.background
      lens.far = before.far
      lens.updateProjectionMatrix()
    }
  }, [get])
}

function Floor() {
  const material = useMemo(
    () => new THREE.ShaderMaterial({ vertexShader: floorVertex, fragmentShader: floorFragment, uniforms: { uTime: clock, uRadius: radius }, fog: false }),
    [],
  )
  const geometry = useMemo(() => buildFloor(), [])
  const seed = useRef(terrain.seed)
  // A retry rolls new ground: lift the same mesh to it
  useFrame(() => {
    if (seed.current === terrain.seed) return
    seed.current = terrain.seed
    setFloorHeights(geometry)
  })
  return <mesh geometry={geometry} material={material} frustumCulled={false} />
}

/** The glowing edge: an open cylinder seen from inside */
function Wall() {
  const material = useMemo(
    () => glow({ vertexShader: wallVertex, fragmentShader: wallFragment, uniforms: { uTime: clock }, side: THREE.BackSide }),
    [],
  )
  return (
    <mesh position-y={3} material={material} frustumCulled={false}>
      <cylinderGeometry args={[ARENA.radius, ARENA.radius, 6, 128, 1, true]} />
    </mesh>
  )
}

function Sky() {
  const material = useMemo(
    () => new THREE.ShaderMaterial({ vertexShader: skyVertex, fragmentShader: skyFragment, uniforms: { uTime: clock }, side: THREE.BackSide, depthWrite: false, fog: false }),
    [],
  )
  return (
    <mesh material={material} renderOrder={-10} frustumCulled={false}>
      <sphereGeometry args={[240, 24, 12]} />
    </mesh>
  )
}

function Motes() {
  const { geometry, material } = useMemo(() => {
    const rand = seeded(21)
    const pos = new Float32Array(MOTES * 3)
    const seed = new Float32Array(MOTES)
    for (let i = 0; i < MOTES; i++) {
      const a = rand() * Math.PI * 2
      const d = Math.sqrt(rand()) * (ARENA.radius + 8)
      pos.set([Math.cos(a) * d, rand() * 22, Math.sin(a) * d], i * 3)
      seed[i] = rand()
    }
    const g = new THREE.BufferGeometry()
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3))
    g.setAttribute('aSeed', new THREE.BufferAttribute(seed, 1))
    return { geometry: g, material: glow({ vertexShader: moteVertex, fragmentShader: moteFragment, uniforms: { uTime: clock } }) }
  }, [])
  return <points args={[geometry, material]} frustumCulled={false} />
}

/** Four rings that launch you: a flat glowing disc and a column of chevrons in one mesh each */
function Pads() {
  const mesh = useRef<THREE.InstancedMesh>(null)
  const material = useMemo(
    () => glow({ vertexShader: padVertex, fragmentShader: padFragment, uniforms: { uTime: clock }, side: THREE.DoubleSide }),
    [],
  )
  const geometry = useMemo(() => {
    const disc = new THREE.CircleGeometry(1.8, 48).rotateX(-Math.PI / 2).translate(0, 0.04, 0)
    const column = new THREE.CylinderGeometry(ARENA.pads[0].r, ARENA.pads[0].r, 5, 32, 1, true).translate(0, 2.5, 0)
    return mergeGeometries([disc, column])
  }, [])
  useLayoutEffect(() => {
    const m = mesh.current
    if (!m) return
    ARENA.pads.forEach((p, i) => m.setMatrixAt(i, new THREE.Matrix4().makeTranslation(p.x, 0, p.z)))
    m.instanceMatrix.needsUpdate = true
  }, [])
  return <instancedMesh ref={mesh} args={[geometry, material, ARENA.pads.length]} frustumCulled={false} />
}

/** The cyberspace the run happens in */
export function Stage() {
  useArenaView()
  useFrame((state) => {
    clock.value = state.clock.elapsedTime
  })
  return (
    <group>
      <hemisphereLight args={['#a58bff', '#ff4d9a', 1.3]} />
      <directionalLight args={['#ffe3c4', 1.5]} position={[18, 40, 12]} />
      <directionalLight args={['#38e4ff', 1.0]} position={[-30, 14, -25]} />
      <Sky />
      <Floor />
      <Wall />
      <Stands />
      <Towers />
      <Beams />
      <Holos />
      <Motes />
      <Pads />
    </group>
  )
}

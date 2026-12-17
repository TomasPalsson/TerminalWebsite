'use client'

import React, { useCallback, useEffect, useMemo, useRef } from 'react'
import { useFrame, useThree, type RootState } from '@react-three/fiber'
import * as THREE from 'three'
import { lathe, mergeParts, rod } from '../../room/geometry'
import { sceneStore } from '../../sceneStore'
import { seededRandom } from '../../random'
import { useSolids, type Solid } from '../colliders'
import { buildHair } from './horsesHair'
import { newBodies, poseHorse } from './horsesLife'
import { furMaterial, hairMaterial, horseUniforms, shadowMaterial } from './horsesMaterials'
import { neckPose, toWorld } from './horsesPose'
import { buildHorse } from './horsesShape'
import { onHead } from './horsesSdf'
import { playHorse } from './horsesSound'
import { Steam, SteamSim, type Breather } from './horsesSteam'
import { HorseTouch, type Act } from './horsesTouch'
import { Herd, type Visitor } from './horsesWander'

/** The gentle hollow between the farm and the lake */
const HOME = { x: 15, z: 34 }
const NAMES = ['Dun horse', 'Black horse', 'Pinto']
const START: [number, number, number][] = [[12.6, 33.4, 0.7], [17.4, 35.2, 2.7], [14.4, 30.4, 4.1]]
const MAX_LAYERS = 3

/** Two circles a horse, front and rear, moved every frame; the walker reads them as they stand */
const SOLIDS: Solid[] = Array.from({ length: START.length * 2 }, () => ({ x: 0, z: 0, r: 0.42 }))

const IDENTITY = new THREE.Matrix4()

const APPLE = mergeParts([
  { shape: lathe([[0.001, -0.036], [0.026, -0.03], [0.04, -0.008], [0.04, 0.016], [0.026, 0.034], [0.008, 0.03], [0.001, 0.024]], 18), color: '#a3241b' },
  { shape: rod(0.003, 0.03, 5), color: '#4a3220', at: [0, 0.04, 0] },
])

/** Everything that is built once and only ever changes by what the frame loop writes into it */
function createHerd() {
  const uniforms = horseUniforms()
  const geometry = buildHorse()
  return {
    uniforms,
    geometry,
    proxy: buildHorse(2.3),
    hair: buildHair(),
    fur: furMaterial(uniforms),
    shadow: shadowMaterial(uniforms),
    strands: hairMaterial(uniforms),
    herd: new Herd(START, seededRandom(17), HOME),
    steam: new SteamSim(START.length),
    bodies: newBodies(),
    breathers: START.map((): Breather => ({ x: 0, y: 0, z: 0, heading: 0, neck: { bend: 0, flex: 0, yaw: 0 }, speed: 0 })),
  }
}
type Built = ReturnType<typeof createHerd>

/** How many coats of hair to draw, by how near the nearest horse is */
const layersFor = (d: number) => (d < 3.5 ? 3 : d < 14 ? 2 : 1)

/** Sounds the horses made; louder the nearer */
function voices(built: Built, cam: THREE.Vector3) {
  const on = sceneStore.getState().sound
  for (const w of built.herd.horses) {
    if (w.sounds.length === 0) continue
    if (on) for (const s of w.sounds) playHorse(s, Math.min(1, Math.max(0.12, 1.2 - w.distanceTo(cam) / 22)))
    w.sounds.length = 0
  }
}

/** Where the head and body can be touched, and the circles others walk round */
function followTouch(built: Built, i: number, heads: (THREE.Group | null)[], bodies: (THREE.Group | null)[]) {
  const w = built.herd.horses[i]
  const y = built.uniforms.uPlace.value[i].y
  const neck = built.breathers[i].neck
  const head = toWorld(neckPose(onHead(0.24, -0.03), 1, true, neck), w.x, y, w.z, w.heading)
  heads[i]?.position.set(...head)
  heads[i]?.rotation.set(0, w.heading, 0)
  bodies[i]?.position.set(w.x, y, w.z)
  bodies[i]?.rotation.set(0, w.heading, 0)
  for (const [k, along] of [0.42, -0.42].entries()) {
    SOLIDS[i * 2 + k].x = w.x + Math.sin(w.heading) * along
    SOLIDS[i * 2 + k].z = w.z + Math.cos(w.heading) * along
  }
}

/** Puts the apple in the mouth of whoever is eating it */
function holdApple(built: Built, apple: THREE.Object3D | null) {
  if (!apple) return
  const at = built.herd.horses.findIndex((w) => w.apple > 0)
  apple.visible = at >= 0
  if (at < 0) return
  const w = built.herd.horses[at]
  const [px, , pz] = built.uniforms.uPlace.value[at].toArray()
  const p = toWorld(neckPose(onHead(0.5, -0.07), 1, true, built.breathers[at].neck), px, built.uniforms.uPlace.value[at].y, pz, w.heading)
  apple.position.set(...p)
  apple.scale.setScalar(0.45 + 0.55 * w.apple)
}

type Parts = { fur: THREE.InstancedMesh | null; apple: THREE.Object3D | null; heads: (THREE.Group | null)[]; bodies: (THREE.Group | null)[] }

/** One frame of the herd: who does what, how each is posed, what it sounds like and what can be touched */
function advance(b: Built, state: RootState, dt: number, parts: Parts) {
  const cam = state.camera.position
  const t = state.clock.elapsedTime
  b.herd.step(dt, cam)
  b.herd.horses.forEach((w, i) => {
    poseHorse(b.uniforms, b.bodies[i], w, i, t, dt, b.breathers[i])
    followTouch(b, i, parts.heads, parts.bodies)
  })
  voices(b, cam)
  const layers = layersFor(b.herd.nearestTo(cam).distanceTo(cam))
  b.uniforms.uShells.value = layers
  if (parts.fur) parts.fur.count = layers * START.length
  const lens = state.camera as THREE.PerspectiveCamera
  b.steam.update(t, dt, b.breathers, state.size.height * state.gl.getPixelRatio() * 0.5 * lens.projectionMatrix.elements[5])
  holdApple(b, parts.apple)
}

export function Horses() {
  const built = useMemo(() => createHerd(), [])
  const live = useRef(built)
  const fur = useRef<THREE.InstancedMesh>(null)
  const apple = useRef<THREE.Mesh>(null)
  const heads = useRef<(THREE.Group | null)[]>([])
  const bodies = useRef<(THREE.Group | null)[]>([])
  const get = useThree((s) => s.get)
  useSolids(SOLIDS)

  useEffect(() => {
    for (const mesh of [fur.current]) for (let i = 0; i < MAX_LAYERS * START.length; i++) mesh?.setMatrixAt(i, IDENTITY)
    if (fur.current) fur.current.instanceMatrix.needsUpdate = true
    return () => {
      for (const g of [built.geometry, built.proxy, built.hair, built.steam.geometry]) g.dispose()
      for (const m of [built.fur, built.shadow, built.strands, built.steam.material]) m.dispose()
    }
  }, [built])

  const act = useCallback(
    (what: Act, i: number) => {
      const w = live.current.herd.horses[i]
      const { x, z } = get().camera.position
      const visitor: Visitor = { x, z }
      if (what === 'tolt') w.tolt(visitor)
      else if (what === 'feed') w.feed()
      else w.stroke()
    },
    [get]
  )

  useFrame((state, delta) => advance(live.current, state, Math.min(delta, 0.1), { fur: fur.current, apple: apple.current, heads: heads.current, bodies: bodies.current }))

  return (
    <>
      <instancedMesh ref={fur} args={[built.geometry, built.fur, MAX_LAYERS * START.length]} frustumCulled={false} receiveShadow />
      <instancedMesh args={[built.proxy, undefined, START.length]} frustumCulled={false} castShadow customDepthMaterial={built.shadow}>
        <meshBasicMaterial colorWrite={false} depthWrite={false} />
      </instancedMesh>
      <mesh geometry={built.hair} material={built.strands} frustumCulled={false} />
      <Steam sim={built.steam} />
      <mesh ref={apple} geometry={APPLE} visible={false}>
        <meshStandardMaterial vertexColors roughness={0.35} />
      </mesh>
      {NAMES.map((name, i) => (
        <HorseTouch key={name} index={i} name={name} act={act} bodyRef={(g) => (bodies.current[i] = g)} headRef={(g) => (heads.current[i] = g)} />
      ))}
    </>
  )
}

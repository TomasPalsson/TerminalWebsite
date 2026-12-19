'use client'

import React, { useEffect, useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import { pilot } from './pilot'
import { slowmo } from './feel'
import { addInstanceData, creatureMaterial, swarmClock, type MotionName } from './swarmMaterial'
import { useArenaModels } from './swarmModels'
import { trailedGeometry } from './fxWrite'
import { setAlongMatrix, setYawMatrix } from './swarmWrite'
import { heightAt } from './terrain'
import type { EnemyKind, GemKind, Run } from './types'

type RunRef = React.RefObject<Run>

const ELITE_SCALE = 1.35

/** Creatures come from the Blender bake (swarmModels.ts), one model per kind, named after it */
const KINDS: Record<EnemyKind, { cap: number; motion: MotionName; opacity?: number }> = {
  bug: { cap: 260, motion: 'bug' },
  virus: { cap: 160, motion: 'virus' },
  leak: { cap: 60, motion: 'leak', opacity: 0.78 },
  daemon: { cap: 40, motion: 'daemon' },
  worm: { cap: 120, motion: 'worm' },
  spammer: { cap: 60, motion: 'spammer' },
  locker: { cap: 30, motion: 'none' },
  boss: { cap: 1, motion: 'boss' },
}

const GEMS: Record<GemKind, { cap: number }> = { xp: { cap: 500 }, chest: { cap: 24 }, heart: { cap: 24 }, magnet: { cap: 12 }, bomb: { cap: 12 } }
const SHOT_CAP = 120
const CRATE_CAP = 8

const ORBIT_CAP = 12
const ORBIT_R = 2.4
const BOLT_CAP = 300

const matrixOf = (m: THREE.InstancedMesh) => m.instanceMatrix.array as Float32Array
const dataOf = (m: THREE.InstancedMesh, name: string) => m.geometry.getAttribute(name) as THREE.InstancedBufferAttribute

/** Marks a mesh's matrices as changed and shows only the first `n` */
function finish(m: THREE.InstancedMesh, n: number) {
  m.count = n
  m.visible = n > 0
  m.instanceMatrix.needsUpdate = true
}

/** Every living creature of one kind: one draw call, one matrix and three floats each */
function Herd({ run, kind, model }: { run: RunRef; kind: EnemyKind; model: THREE.BufferGeometry }) {
  const ref = useRef<THREE.InstancedMesh>(null)
  const { cap, motion, opacity } = KINDS[kind]
  const geometry = useMemo(() => addInstanceData(model.clone(), cap), [model, cap])
  const material = useMemo(() => creatureMaterial({ motion, opacity, smooth: true }), [motion, opacity])
  useEffect(() => {
    ref.current?.instanceMatrix.setUsage(THREE.DynamicDrawUsage)
  }, [])

  useFrame(() => {
    const m = ref.current
    if (!m) return
    const [flash, elite, phase] = [dataOf(m, 'aFlash'), dataOf(m, 'aElite'), dataOf(m, 'aPhase')]
    const list = run.current.enemies
    const mats = matrixOf(m)
    let n = 0
    for (let i = 0; i < list.length && n < cap; i++) {
      const e = list[i]
      if (e.dead || e.kind !== kind) continue
      setYawMatrix(mats, n, e.x, e.y, e.z, e.yaw, e.elite ? ELITE_SCALE : 1)
      // The boss's wind-up blinks white: the charge is coming
      const warn = e.mode === 'windup' ? 0.3 + 0.3 * Math.sin(e.modeT * 40) : 0
      flash.array[n] = Math.max(e.flash, warn)
      elite.array[n] = e.elite ? 1 : 0
      phase.array[n] = (e.id * 0.618) % 6.283
      n++
    }
    ;[flash, elite, phase].forEach((a) => (a.needsUpdate = true))
    finish(m, n)
  })
  return <instancedMesh ref={ref} args={[geometry, material, cap]} frustumCulled={false} />
}

/** Collectables of one kind: spin and bob, the rare ones pulse */
function Pickups({ run, kind, model }: { run: RunRef; kind: GemKind; model: THREE.BufferGeometry }) {
  const ref = useRef<THREE.InstancedMesh>(null)
  const { cap } = GEMS[kind]
  const geometry = useMemo(() => addInstanceData(model.clone(), cap), [model, cap])
  const material = useMemo(() => creatureMaterial({ motion: 'none', roughness: 0.35, smooth: kind !== 'xp' }), [kind])
  useFrame(() => {
    const m = ref.current
    if (!m) return
    const list = run.current.gems
    const mats = matrixOf(m)
    let n = 0
    for (let i = 0; i < list.length && n < cap; i++) {
      const g = list[i]
      if (g.kind !== kind) continue
      const rare = kind === 'xp' ? 1 : 1.3 + 0.1 * Math.sin(g.age * 6)
      const size = kind === 'xp' ? 0.7 + 0.08 * Math.min(g.value - 1, 6) : rare
      // Pulled gems fly at the eye: shrink them over the last metres so they never fill the screen
      // Never all the way to 0: a zero scale breaks the lit shader's normals and the bloom smears that over the screen
      const near = Math.max(0.15, Math.min(1, Math.hypot(g.x - pilot.x, g.y - pilot.y, g.z - pilot.z) / 2.5))
      setYawMatrix(mats, n, g.x, g.y + 0.1 * Math.sin(g.age * 3 + g.id), g.z, g.age * 2.5 + g.id, size * near)
      n++
    }
    finish(m, n)
  })
  return <instancedMesh ref={ref} args={[geometry, material, cap]} frustumCulled={false} />
}

/** Glowing green capsules with a soft trail, stretched along where they are going */
function Bolts({ run }: { run: RunRef }) {
  const ref = useRef<THREE.InstancedMesh>(null)
  const geometry = useMemo(() => trailedGeometry(new THREE.CapsuleGeometry(0.8, 1.2, 4, 8).rotateX(Math.PI / 2), [1.6, 2.6, 1.8], 6, 1.5, [0.15, 0.9, 0.4]), [])
  const material = useMemo(
    () => new THREE.MeshBasicMaterial({ vertexColors: true, blending: THREE.AdditiveBlending, transparent: true, depthWrite: false, toneMapped: false, fog: false }),
    [],
  )
  useFrame(() => {
    const m = ref.current
    if (!m) return
    const list = run.current.bolts
    const mats = matrixOf(m)
    let n = 0
    for (let i = 0; i < list.length && n < BOLT_CAP; i++) {
      const b = list[i]
      const r = b.radius * (b.mini ? 0.6 : 1)
      setAlongMatrix(mats, n, b.x, b.y, b.z, b.vx, b.vy, b.vz, r, r * 1.6)
      n++
    }
    finish(m, n)
  })
  return <instancedMesh ref={ref} args={[geometry, material, BOLT_CAP]} frustumCulled={false} />
}

/** The spammers' packets: red, spinning, pointed along their flight */
function Shots({ run, model }: { run: RunRef; model: THREE.BufferGeometry }) {
  const ref = useRef<THREE.InstancedMesh>(null)
  const geometry = useMemo(() => addInstanceData(model.clone(), SHOT_CAP), [model])
  const material = useMemo(() => creatureMaterial({ motion: 'none', smooth: true }), [])
  useFrame(() => {
    const m = ref.current
    if (!m) return
    const list = run.current.shots
    const mats = matrixOf(m)
    let n = 0
    for (let i = 0; i < list.length && n < SHOT_CAP; i++) {
      const b = list[i]
      setAlongMatrix(mats, n, b.x, b.y, b.z, b.vx, 0, b.vz, 1.2, 1.2)
      n++
    }
    finish(m, n)
  })
  return <instancedMesh ref={ref} args={[geometry, material, SHOT_CAP]} frustumCulled={false} />
}

/** Breakable data caches: they turn slowly and flash when shot */
function Crates({ run, model }: { run: RunRef; model: THREE.BufferGeometry }) {
  const ref = useRef<THREE.InstancedMesh>(null)
  const geometry = useMemo(() => addInstanceData(model.clone(), CRATE_CAP), [model])
  const material = useMemo(() => creatureMaterial({ motion: 'none', roughness: 0.4 }), [])
  useFrame(() => {
    const m = ref.current
    if (!m) return
    const list = run.current.crates
    const mats = matrixOf(m)
    let n = 0
    for (let i = 0; i < list.length && n < CRATE_CAP; i++) {
      const c = list[i]
      setYawMatrix(mats, n, c.x, heightAt(c.x, c.z) + 0.5 + 0.05 * Math.sin(swarmClock.value * 2 + c.id), c.z, swarmClock.value * 0.4 + c.id, 1)
      n++
    }
    finish(m, n)
  })
  return <instancedMesh ref={ref} args={[geometry, material, CRATE_CAP]} frustumCulled={false} />
}

/** The cursor weapon: blocks circling the player, blinking like a text caret */
function Orbit({ run }: { run: RunRef }) {
  const ref = useRef<THREE.InstancedMesh>(null)
  const geometry = useMemo(() => trailedGeometry(new THREE.BoxGeometry(0.2, 0.34, 0.1), [0.4, 1.6, 0.7], 0.9, 0.1, [0.05, 0.45, 0.2]), [])
  const material = useMemo(
    () => new THREE.MeshBasicMaterial({ vertexColors: true, blending: THREE.AdditiveBlending, transparent: true, depthWrite: false, side: THREE.DoubleSide, toneMapped: false, fog: false }),
    [],
  )
  useFrame(() => {
    const m = ref.current
    if (!m) return
    const r = run.current
    // Same ring as simWeapons.ts: level + 1 carets at 2.4 m, or the BLUE SCREEN evolution's 12 at 3.2 m
    const have = r.upgrades.cursor ?? 0
    const evo = (r.upgrades.bluescreen ?? 0) > 0
    const count = evo ? ORBIT_CAP : have > 0 ? Math.min(have + 1, ORBIT_CAP) : 0
    const radius = evo ? 3.2 : ORBIT_R
    const mats = matrixOf(m)
    for (let i = 0; i < count; i++) {
      const a = r.orbit + (i * Math.PI * 2) / count
      const on = (swarmClock.value * 1.6 + i * 0.37) % 1 < 0.8 ? 1 : 0.35
      setYawMatrix(mats, i, pilot.x + Math.cos(a) * radius, 0.9, pilot.z + Math.sin(a) * radius, -a, on)
    }
    finish(m, count)
  })
  return <instancedMesh ref={ref} args={[geometry, material, ORBIT_CAP]} frustumCulled={false} />
}

/** Everything the simulation has on the floor: creatures, bolts, gems, orbiting cursors */
export function Swarm({ run }: { run: RunRef }) {
  const models = useArenaModels()
  useFrame((_, dt) => {
    // Game time, not wall time: creatures wiggle in slow motion along with everything else
    swarmClock.value += Math.min(dt, 0.05) * slowmo.rate
  })
  return (
    <group>
      {(Object.keys(KINDS) as EnemyKind[]).map((k) => (
        <Herd key={k} run={run} kind={k} model={models[k]} />
      ))}
      {(Object.keys(GEMS) as GemKind[]).map((k) => (
        <Pickups key={k} run={run} kind={k} model={models[k]} />
      ))}
      <Bolts run={run} />
      <Shots run={run} model={models.shot} />
      <Crates run={run} model={models.crate} />
      <Orbit run={run} />
    </group>
  )
}

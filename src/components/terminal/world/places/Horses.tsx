'use client'

import React, { useCallback, useEffect, useMemo, useRef } from 'react'
import { useFrame, useThree, type RootState } from '@react-three/fiber'
import * as THREE from 'three'
import { lathe, mergeParts, rod } from '../../room/geometry'
import { sceneStore } from '../../sceneStore'
import { seededRandom } from '../../random'
import { useSolids, type Solid } from '../colliders'
import { groundAt } from '../terrain'
import { Actor } from '../creatures/actor'
import { useCreature } from '../creatures/models'
import { Watch, viewFrom } from '../creatures/sight'
import { COATS, dress, undress } from './horsesCoat'
import { HorseRig, type Carriage } from './horsesRig'
import { Planting } from './horsesPlant'
import { playHorse } from './horsesSound'
import { WALK_COVERS, bank, clipFor, collected, footing, paceFor, reachFor, smooth, type Footing } from './horsesStance'
import { Steam, SteamSim, type Breather } from './horsesSteam'
import { Stride } from './horsesStride'
import { HorseTouch, type Act } from './horsesTouch'
import { Herd, type Visitor, type Wanderer } from './horsesWander'

/** The gentle hollow between the farm and the lake */
const HOME = { x: 15, z: 34 }
const START: [number, number, number][] = [[12.6, 33.4, 0.7], [17.4, 35.2, 2.7], [14.4, 30.4, 4.1]]
/** No two the same size */
const SIZES = [1, 0.96, 1.04]
/** The hooves stand this deep in the snow */
const SUNK = 0.03

const floor = (x: number, z: number) => groundAt(x, z) - SUNK

/** Two circles a horse, front and rear, moved every frame; the walker reads them as they stand */
const SOLIDS: Solid[] = Array.from({ length: START.length * 2 }, () => ({ x: 0, z: 0, r: 0.42 }))

const APPLE = mergeParts([
  { shape: lathe([[0.001, -0.036], [0.026, -0.03], [0.04, -0.008], [0.04, 0.016], [0.026, 0.034], [0.008, 0.03], [0.001, 0.024]], 18), color: '#a3241b' },
  { shape: rod(0.003, 0.03, 5), color: '#4a3220', at: [0, 0.04, 0] },
])

/** One horse on stage: the model's copy, the bones moved by hand, and what it keeps between frames */
type Horse = { actor: Actor; watch: Watch; unseen: boolean; rig: HorseRig; stride: Stride; plant: Planting; size: number; covers: number; ground: Footing; carriage: Carriage; breather: Breather; skins: THREE.MeshStandardMaterial[] }

type Model = ConstructorParameters<typeof Actor>[0]

function createHorse(model: Model, i: number): Horse {
  const actor = new Actor(model)
  actor.root.rotation.order = 'YXZ'
  actor.root.scale.setScalar(SIZES[i])
  // Before it is posed by hand at all, its walk is gone through once to see how its legs hang
  const stride = new Stride(actor.root)
  const walk = model.animations.find((clip) => clip.name === 'walk')
  actor.play('walk', { fade: 0 })
  stride.learn((u) => actor.mixer.setTime(u * (walk?.duration ?? 1)))
  actor.mixer.setTime(0)
  actor.play('stand', { fade: 0 })
  actor.update(0)
  const rig = new HorseRig(actor.root)
  return {
    actor,
    watch: new Watch(actor.root),
    unseen: false,
    rig,
    stride,
    plant: new Planting(actor.root, stride, floor),
    size: SIZES[i],
    covers: stride.length / (walk?.duration ?? 1) || WALK_COVERS,
    ground: { y: 0, pitch: 0, roll: 0 },
    carriage: { swish: 0, lift: 0, breath: 0, collect: 0 },
    breather: { nose: rig.nose, ahead: rig.ahead, speed: 0 },
    skins: dress(actor.root, COATS[i]),
  }
}

/** Everything that is built once and only ever changes by what the frame loop writes into it */
function createHerd(model: Model) {
  const horses = START.map((_, i) => createHorse(model, i))
  return { horses, herd: new Herd(START, seededRandom(17), HOME), steam: new SteamSim(START.length), breathers: horses.map((h) => h.breather) }
}
type Built = ReturnType<typeof createHerd>

/** Sounds the horses made; louder the nearer */
function voices(built: Built, cam: THREE.Vector3) {
  const on = sceneStore.getState().sound
  for (const w of built.herd.horses) {
    if (w.sounds.length === 0) continue
    if (on) for (const s of w.sounds) playHorse(s, Math.min(1, Math.max(0.12, 1.2 - w.distanceTo(cam) / 22)))
    w.sounds.length = 0
  }
}

const FROM = new THREE.Vector3()

/** Out of sight a horse is only moved: where it stands and which way it faces, and its head with it, for its breath */
function moveHorse(h: Horse, w: Wanderer) {
  const root = h.actor.root
  FROM.copy(root.position)
  root.position.set(w.x, floor(w.x, w.z), w.z)
  root.rotation.y = w.heading
  h.rig.nose.add(root.position).sub(FROM)
  h.rig.poll.add(root.position).sub(FROM)
  h.breather.speed = w.speed
  h.unseen = true
}

/** Stands one horse where its wanderer is, in the clip that goes with its speed, and holds its head as it means to */
function poseHorse(h: Horse, w: Wanderer, i: number, t: number, dt: number) {
  // Back in sight after being moved unposed: its hooves stand where this pose has them, not where they were left
  if (h.unseen) h.plant.forget()
  h.unseen = false
  const { y, pitch, roll } = footing(w.x, w.z, w.heading, h.ground)
  const moving = smooth(0.1, 0.4, w.speed)
  const run = collected(w.speed)
  const sway = (1 - moving) * Math.sin(t * 0.31 + i * 2) * 0.012
  const clip = clipFor(w.speed, h.actor.playing)
  const reach = clip === 'walk' ? reachFor(w.speed, h.size) : 1
  // A leg that reaches stands lower: the body comes down by what the hooves were found to be short of the ground
  h.actor.root.position.set(w.x, y - SUNK + h.plant.sink * h.size, w.z)
  h.actor.root.rotation.set(pitch, w.heading, roll - bank(w.speed, w.turn) + sway)
  // It sets off from the moment of the walk that is most like the way it stands now, and takes a little longer to come to rest
  if (clip !== h.actor.playing) h.actor.play(clip, clip === 'walk' ? { fade: 0.4, from: h.stride.nearest() } : { fade: 0.6 })
  h.actor.pace(clip === 'walk' ? paceFor(w.speed, h.size, h.covers) : 1)
  h.actor.update(dt)
  h.carriage.swish = 0.2 * Math.sin(t * 1.3 + i) * (1 - run) + 0.12 * run * Math.sin(t * 7 + i)
  h.carriage.lift = 0.04 + 0.1 * moving + 0.5 * run
  h.carriage.breath = Math.sin(t * (1.6 + 2.4 * run) + i * 1.9)
  h.carriage.collect = run
  h.rig.pose(w.neck, h.carriage)
  // The legs last: the neck's first bone carries the shoulders, and a hoof is held where it stands whatever moved it
  h.stride.reach(reach, h.actor.phaseOf('walk'), h.actor.weightOf('walk'))
  h.plant.update(dt, clip === 'walk', h.actor.phaseOf('walk'), 1 + 0.5 * run)
  h.breather.speed = w.speed
}

/** Where the head and body can be touched, and the circles others walk round */
function followTouch(h: Horse, w: Wanderer, i: number, head: THREE.Group | null, body: THREE.Group | null) {
  head?.position.lerpVectors(h.rig.poll, h.rig.nose, 0.5)
  head?.rotation.set(0, w.heading + w.gaze, 0)
  body?.position.copy(h.actor.root.position)
  body?.rotation.set(0, w.heading, 0)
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
  const { nose, ahead } = built.horses[at].rig
  apple.position.copy(nose).addScaledVector(ahead, 0.05)
  apple.position.y -= 0.05
  apple.scale.setScalar(0.45 + 0.55 * built.herd.horses[at].apple)
}

type Parts = { apple: THREE.Object3D | null; heads: (THREE.Group | null)[]; bodies: (THREE.Group | null)[] }

/** One frame of the herd: who does what, how each is posed, what it sounds like and what can be touched */
function advance(b: Built, state: RootState, dt: number, parts: Parts) {
  const cam = state.camera.position
  const t = state.clock.elapsedTime
  const view = viewFrom(state.camera)
  b.herd.step(dt, cam)
  b.herd.horses.forEach((w, i) => {
    const h = b.horses[i]
    // Posed with the time it is owed when it is looked at, and from far off every few frames; otherwise only moved
    const due = h.watch.take(view, dt)
    if (due > 0) poseHorse(h, w, i, t, Math.min(due, 0.2))
    else if (!h.watch.seen) moveHorse(h, w)
    followTouch(b.horses[i], w, i, parts.heads[i], parts.bodies[i])
  })
  voices(b, cam)
  const lens = state.camera as THREE.PerspectiveCamera
  b.steam.update(t, dt, b.breathers, state.size.height * state.gl.getPixelRatio() * 0.5 * lens.projectionMatrix.elements[5])
  holdApple(b, parts.apple)
}

/** Three Icelandic horses in their winter coats: they graze, wander, come to meet you, take an apple and tolt */
export function Horses() {
  const model = useCreature('horse')
  const built = useMemo(() => createHerd(model), [model])
  const apple = useRef<THREE.Mesh>(null)
  const heads = useRef<(THREE.Group | null)[]>([])
  const bodies = useRef<(THREE.Group | null)[]>([])
  const get = useThree((s) => s.get)
  useSolids(SOLIDS)

  useEffect(
    () => () => {
      for (const horse of built.horses) {
        horse.actor.dispose()
        undress(horse.skins)
      }
      built.steam.geometry.dispose()
      built.steam.material.dispose()
    },
    [built]
  )

  const act = useCallback(
    (what: Act, i: number) => {
      const w = built.herd.horses[i]
      const { x, z } = get().camera.position
      const visitor: Visitor = { x, z }
      if (what === 'tolt') w.tolt(visitor)
      else if (what === 'feed') w.feed()
      else w.stroke()
    },
    [get, built]
  )

  useFrame((state, delta) => advance(built, state, Math.min(delta, 0.1), { apple: apple.current, heads: heads.current, bodies: bodies.current }))

  return (
    <>
      {built.horses.map((horse, i) => (
        <primitive key={COATS[i].name} object={horse.actor.root} />
      ))}
      <Steam sim={built.steam} />
      <mesh ref={apple} geometry={APPLE} visible={false}>
        <meshStandardMaterial vertexColors roughness={0.35} />
      </mesh>
      {COATS.map((coat, i) => (
        <HorseTouch key={coat.name} index={i} name={coat.name} act={act} bodyRef={(g) => (bodies.current[i] = g)} headRef={(g) => (heads.current[i] = g)} />
      ))}
    </>
  )
}

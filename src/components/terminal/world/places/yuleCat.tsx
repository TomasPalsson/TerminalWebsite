'use client'

import React, { useEffect, useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import { Actor } from '../creatures/actor'
import { useCreature } from '../creatures/models'
import { boneNamed } from '../creatures/quadruped'
import { KEEP_AWAY, perchFor, showing, type Perch } from './yuleCatWatch'

/** The farm cat's own model, this many times its size: about fifteen metres to the ears */
const SIZE = 46
/** It stands this far turned from facing the walker, so that its back and tail show, and turns its head the rest */
const SIDEWAYS = 1.05
const NECK = ['Wolf_Neck_01SHJnt', 'Wolf_Neck_02SHJnt', 'Wolf_Neck_TopSHJnt']
/** From the joint of its jaw to between its eyes, and from there to each eye, in the cat's own metres */
const [BROW, APART, FORWARD] = [0.03, 0.017, 0.03]
const EYE = '#7dff5a'
const EYE_SIZE = 0.011

const [AT, RIGHT, TOWARDS] = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()]
const UP = new THREE.Vector3(0, 1, 0)

/** The cat as a black shape with two eyes of its own light, hidden until it shows */
function build(model: { scene: THREE.Object3D; animations: THREE.AnimationClip[] }) {
  const actor = new Actor(model)
  const black = new THREE.MeshBasicMaterial({ color: '#010203', transparent: true, opacity: 0, fog: false })
  actor.root.traverse((o) => {
    const mesh = o as THREE.Mesh
    if (!mesh.isMesh) return
    mesh.material = black
    mesh.castShadow = false
    mesh.renderOrder = 2
  })
  actor.root.scale.setScalar(SIZE)
  actor.root.visible = false
  // Stood once in its clip's first moment and never played: a shape that size does not fidget
  actor.play(model.animations[0]?.name ?? '', { fade: 0 })
  actor.update(0)
  const glow = new THREE.MeshBasicMaterial({ color: new THREE.Color(EYE).multiplyScalar(3), transparent: true, opacity: 0, toneMapped: false, fog: false, depthTest: false })
  const lens = new THREE.CircleGeometry(1, 12).scale(1, 0.62, 1)
  const eyes = [-1, 1].map(() => Object.assign(new THREE.Mesh(lens, glow), { visible: false, renderOrder: 3 }))
  const necks = NECK.map((name) => boneNamed(actor.root, name)).filter((bone): bone is THREE.Object3D => !!bone)
  return { actor, black, glow, lens, eyes, necks, rest: necks.map((bone) => bone.quaternion.clone()), jaw: boneNamed(actor.root, 'Wolf_Head_Jaw') }
}

type Cat = ReturnType<typeof build>
const TURN = new THREE.Quaternion()

/** Stands the cat on a perch, side on to the walker with its head turned to them, and its eyes where its head now is */
function stand(cat: Cat, perch: Perch, eye: THREE.Vector3) {
  const { actor, necks, rest, eyes, jaw } = cat
  const towards = Math.atan2(eye.x - perch.x, eye.z - perch.z)
  actor.root.position.set(perch.x, perch.y, perch.z)
  actor.root.rotation.set(0, towards + SIDEWAYS, 0)
  necks.forEach((bone, i) => bone.quaternion.copy(rest[i]))
  actor.root.updateMatrixWorld(true)
  // Each joint of the neck takes its share of the turn back towards the walker, about the world's upright
  necks.forEach((bone) => {
    bone.parent?.getWorldQuaternion(TURN)
    AT.copy(UP).applyQuaternion(TURN.invert())
    bone.quaternion.premultiply(TURN.setFromAxisAngle(AT, -SIDEWAYS / necks.length))
  })
  actor.root.updateMatrixWorld(true)
  if (!jaw) return
  jaw.getWorldPosition(AT)
  TOWARDS.set(eye.x - AT.x, 0, eye.z - AT.z).normalize()
  RIGHT.crossVectors(UP, TOWARDS)
  eyes.forEach((mesh, i) => {
    mesh.position.copy(AT).addScaledVector(UP, BROW * SIZE).addScaledVector(TOWARDS, FORWARD * SIZE).addScaledVector(RIGHT, (i ? 1 : -1) * APART * SIZE)
    mesh.rotation.set(0, Math.atan2(TOWARDS.x, TOWARDS.z), 0)
  })
}

/** Shows as much of the cat as there is to see: its shape, the light of its eyes, and how far their lids are open */
function reveal(cat: Cat, shown: boolean, body: number, eyes: number, lids: number) {
  cat.actor.root.visible = shown && body > 0
  cat.black.opacity = body
  cat.glow.opacity = eyes
  for (const eye of cat.eyes) {
    eye.visible = shown && eyes > 0
    eye.scale.set(EYE_SIZE * SIZE, EYE_SIZE * SIZE * lids, 1)
  }
}

/** Jólakötturinn on the rim of the valley, now and then, from 1 December to 6 January */
export function YuleCat() {
  const model = useCreature('cat')
  const cat = useMemo(() => build(model), [model])
  const state = useRef({ since: 0, round: -1, perch: null as Perch | null, fled: -1 })
  useEffect(
    () => () => {
      cat.actor.dispose()
      for (const thing of [cat.black, cat.glow, cat.lens]) thing.dispose()
    },
    [cat]
  )

  useFrame(({ camera }, delta) => {
    const now = state.current
    now.since += Math.min(delta, 0.1)
    const { round, eyes, body } = showing(now.since)
    const shown = eyes > 0 && round !== now.fled
    reveal(cat, shown, 0, 0, 0)
    if (!shown) return
    if (round !== now.round || !now.perch) {
      now.round = round
      camera.getWorldDirection(TOWARDS)
      now.perch = perchFor({ x: camera.position.x, z: camera.position.z, fx: TOWARDS.x, fz: TOWARDS.z })
      // Posed once, where it shows: nothing of it is worked out while it is away
      stand(cat, now.perch, camera.position)
    }
    if (Math.hypot(camera.position.x - now.perch.x, camera.position.z - now.perch.z) < KEEP_AWAY) now.fled = round
    // The eyes open, and once in a while it blinks
    reveal(cat, true, body, eyes, Math.min(1, eyes * 1.6) * (1 - Math.max(0, 1 - Math.abs(((now.since * 0.31) % 1) - 0.5) * 30)))
  })

  return (
    <>
      <primitive object={cat.actor.root} />
      {cat.eyes.map((eye, i) => (
        <primitive key={i} object={eye} />
      ))}
    </>
  )
}

'use client'

import React, { useContext, useEffect, useRef } from 'react'
import { useFrame, useThree, type ThreeEvent } from '@react-three/fiber'
import * as THREE from 'three'
import { sceneStore } from '../sceneStore'
import { PlaceContext } from '../world/place'
import { groundAt } from '../world/terrain'
import { carry, letGo, pickUp } from './carry'
import { makeBody } from './physics'
import { handles, isReachable, perform, point, unpoint, type Handle, type Motion, type Touch } from './touches'

const BOX = new THREE.BoxGeometry(1, 1, 1)
const INVISIBLE = new THREE.MeshBasicMaterial()
/** Nothing is harder to hit than this, in metres */
const SMALLEST = 0.035
/** A press that moves further than this many pixels is a drag */
const DRAG = 6

const busy = () => {
  const { walk, film, game } = sceneStore.getState()
  return walk || film || game
}

type Orbit = { enabled: boolean }

/** Pointer handlers for a hit box at the desk: hover names it, a click touches it, a drag picks it up */
function usePointer(handle: React.RefObject<Handle | null>) {
  const get = useThree((s) => s.get)

  const startDrag = (e: ThreeEvent<PointerEvent>) => {
    const it = handle.current
    if (!it?.body || busy() || e.button !== 0) return
    e.stopPropagation()
    const { camera, gl, controls } = get()
    const orbit = controls as unknown as Orbit | null
    // Before the orbit controls hear of this press, or the room would turn along
    if (orbit) orbit.enabled = false
    const from = { x: e.clientX, y: e.clientY }
    let dragging = false
    const onMove = (m: PointerEvent) => {
      if (!dragging && Math.hypot(m.clientX - from.x, m.clientY - from.y) < DRAG) return
      if (!dragging) pickUp(it, camera)
      dragging = true
      document.body.style.cursor = 'grabbing'
      const box = gl.domElement.getBoundingClientRect()
      carry(camera, { x: ((m.clientX - box.left) / box.width) * 2 - 1, y: 1 - ((m.clientY - box.top) / box.height) * 2 })
    }
    const onUp = () => {
      window.removeEventListener('pointermove', onMove)
      window.removeEventListener('pointerup', onUp)
      window.removeEventListener('pointercancel', onUp)
      if (orbit) orbit.enabled = !busy()
      document.body.style.cursor = ''
      if (dragging) letGo()
    }
    window.addEventListener('pointermove', onMove)
    window.addEventListener('pointerup', onUp)
    window.addEventListener('pointercancel', onUp)
  }

  return {
    onPointerDown: startDrag,
    onClick: (e: ThreeEvent<MouseEvent>) => {
      if (!handle.current || busy() || !isReachable(handle.current.touch, false)) return
      e.stopPropagation()
      if (e.delta < DRAG) perform(handle.current)
    },
    onPointerOver: (e: ThreeEvent<PointerEvent>) => {
      if (!handle.current || busy() || !isReachable(handle.current.touch, false)) return
      e.stopPropagation()
      point(handle.current.touch.label)
      document.body.style.cursor = handle.current.body ? 'grab' : 'pointer'
    },
    onPointerOut: () => {
      unpoint(handle.current?.touch.label)
      document.body.style.cursor = ''
    },
  }
}

const SECONDS: Record<Motion, number> = { hop: 0.55, wobble: 1.1, spin: 1, shake: 0.7, nod: 0.9, eat: 0.4 }
const BITES = 3
/** Until there is another one */
const REFILL = 12

/** Pose of a touched thing, `t` seconds after the touch */
function pose(group: THREE.Object3D, motion: Motion, t: number, kicks: number) {
  const k = t / SECONDS[motion]
  const fade = Math.max(0, 1 - k)
  if (motion === 'hop') group.position.y += Math.abs(Math.sin(k * Math.PI * 2)) * 0.05 * fade
  if (motion === 'wobble') group.rotation.z += Math.sin(t * 20) * 0.16 * fade * fade
  if (motion === 'spin') group.rotation.y += k * k * (3 - 2 * k) * Math.PI * 2
  if (motion === 'shake') group.rotation.y += Math.sin(t * 55) * 0.06 * fade
  if (motion === 'nod') group.rotation.x += Math.sin(k * Math.PI) * 0.35
  if (motion === 'eat') group.scale.setScalar(Math.max(0.001, 1 - (kicks % (BITES + 1)) * 0.27 + Math.sin(k * Math.PI) * 0.08))
}

/** Puts the group where the physics has the body, with any touch animation on top */
function useMotion(handle: React.RefObject<Handle | null>, group: React.RefObject<THREE.Group | null>) {
  const seen = useRef(0)
  const since = useRef(Infinity)
  const moved = useRef(false)
  useFrame((_, delta) => {
    const it = handle.current
    if (!it || !group.current) return
    if (it.kicks !== seen.current) {
      seen.current = it.kicks
      since.current = 0
    }
    const { motion } = it.touch
    const animating = motion !== undefined && since.current < SECONDS[motion]
    const awake = it.body !== null && !it.body.asleep
    // One more frame after it stops, to land exactly
    if (!animating && !awake && !moved.current) return eaten(it, seen, since, delta)
    moved.current = animating || awake
    const { body } = it
    if (body) {
      group.current.position.set(body.at.x - body.home.x, body.at.y - body.home.y, body.at.z - body.home.z)
      group.current.rotation.set(body.turn.x, body.turn.y, body.turn.z)
    } else {
      group.current.position.set(0, 0, 0)
      group.current.rotation.set(0, 0, 0)
    }
    if (motion && animating) pose(group.current, motion, since.current, it.kicks)
    since.current += delta
  })
}

/** Something finished off comes back after a while */
function eaten(it: Handle, seen: React.RefObject<number>, since: React.RefObject<number>, delta: number) {
  since.current += delta
  if (it.touch.motion !== 'eat' || it.kicks % (BITES + 1) !== BITES || since.current < REFILL) return
  it.kicks += 1
  seen.current = it.kicks
  since.current = 0
}

/** Bounds of everything drawn in `group`, in the group's own space */
function boundsOf(group: THREE.Object3D): THREE.Box3 {
  group.updateWorldMatrix(true, true)
  const toLocal = group.matrixWorld.clone().invert()
  const bounds = new THREE.Box3()
  group.traverse((obj) => {
    const mesh = obj as THREE.Mesh
    if (!mesh.isMesh || mesh.geometry === BOX || mesh.userData.untouchable) return
    mesh.geometry.computeBoundingBox()
    bounds.union(mesh.geometry.boundingBox!.clone().applyMatrix4(toLocal.clone().multiply(mesh.matrixWorld)))
  })
  return bounds
}

type Props = {
  touch: Touch
  at?: [number, number, number]
  /** Size of the hit box; left out, it is fitted around the children */
  size?: [number, number, number]
  children?: React.ReactNode
}

/**
 * Makes its children something to touch. Only a plain box is ever tested against the pointer, never the model
 * inside it. `at` must be in room coordinates for loose things.
 */
export function Touchable({ touch, at = [0, 0, 0], size, children }: Props) {
  const group = useRef<THREE.Group>(null)
  const hit = useRef<THREE.Mesh>(null)
  const handle = useRef<Handle | null>(null)
  const place = useContext(PlaceContext)
  const [x, y, z] = at

  useEffect(() => {
    const [mesh, inside] = [hit.current, group.current]
    if (!mesh || !inside) return
    if (!size) {
      const bounds = boundsOf(inside)
      if (bounds.isEmpty()) return
      bounds.getCenter(mesh.position)
      bounds.getSize(mesh.scale).max(new THREE.Vector3(SMALLEST, SMALLEST, SMALLEST))
    }
    const radius = THREE.MathUtils.clamp(Math.max(mesh.scale.x, mesh.scale.z) / 2, 0.02, 0.14)
    const it: Handle = { touch, hit: mesh, body: touch.loose ? makeBody([x, y, z], radius, place === 'world' ? groundAt : undefined) : null, kicks: 0, place }
    handle.current = it
    handles.set(mesh, it)
    return () => {
      handles.delete(mesh)
      unpoint(touch.label)
    }
  }, [touch, size, x, y, z, place])

  useMotion(handle, group)
  const pointer = usePointer(handle)
  return (
    <group position={at}>
      <group ref={group}>
        {children}
        <mesh ref={hit} geometry={BOX} material={INVISIBLE} visible={false} scale={size} {...pointer} />
      </group>
    </group>
  )
}

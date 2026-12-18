'use client'

import React, { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import * as THREE from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { sceneStore, useSceneStore } from '../sceneStore'
import { Touchable } from '../touch/Touchable'
import type { Touch } from '../touch/touches'
import { fineLook, mergeFine } from './places/fineLook'
import { useScans } from './scans'
import { Sledge } from './sledge'
import { markerParts, sledgeParts } from './sledgeParts'
import { PLACES, groundAt, slopeAt } from './terrain'
import { steering } from './wishes'
import { setLayer } from './worldAudio'

/** At the top, pointing down towards the lake */
const TOP = { x: PLACES.sledhill.x + 6, z: PLACES.sledhill.z + 1, yaw: Math.atan2(-(PLACES.lake.x - PLACES.sledhill.x), -(PLACES.lake.z - PLACES.sledhill.z)) }

const EYE = 0.95
/** Wider at speed, so it feels like it */
const RUSH = 14

const UP = new THREE.Vector3(0, 1, 0)
const NORMAL = new THREE.Vector3()
const LEAN = new THREE.Quaternion()

/** Lays the sledge on the slope it is on */
function lie(group: THREE.Object3D, x: number, y: number, z: number, yaw: number) {
  const [dx, dz] = slopeAt(x, z)
  group.position.set(x, y, z)
  group.quaternion.setFromAxisAngle(UP, yaw).premultiply(LEAN.setFromUnitVectors(UP, NORMAL.set(-dx, 1, -dz).normalize()))
}

/** Takes the camera along: the view turns with the sledge, and looking about is added to that */
function useRide(sledge: React.RefObject<Sledge | null>, group: React.RefObject<THREE.Group | null>, onStop: (s: Sledge) => void) {
  const riding = useSceneStore((s) => s.sledging)
  const camera = useThree((s) => s.camera) as THREE.PerspectiveCamera
  const lens = useRef(camera.fov)
  const get = useThree((s) => s.get)
  // Before the first frame of the ride, which already widens the view: later, the widened view would be taken for the walker's own
  useLayoutEffect(() => {
    if (!riding) return
    const view = get().camera as THREE.PerspectiveCamera
    lens.current = view.fov
    return () => {
      view.fov = lens.current
      view.updateProjectionMatrix()
      setLayer('runners', 0)
    }
  }, [riding, get])

  useFrame(({ camera: view }, frame) => {
    const s = sledge.current
    if (!riding || !s || !group.current) return
    const dt = Math.min(frame, 0.05)
    const yaw = s.yaw
    const going = s.step(dt, steering.turn, steering.brake)
    lie(group.current, s.x, s.height, s.z, s.yaw)
    view.rotateOnWorldAxis(UP, s.yaw - yaw)
    const rattle = Math.min(1, s.speed / 14) * (s.air > 0 ? 0 : 0.012)
    view.position.set(s.x + Math.sin(s.yaw) * 0.15, s.height + EYE + (Math.random() - 0.5) * rattle, s.z + Math.cos(s.yaw) * 0.15)
    const lensed = view as THREE.PerspectiveCamera
    lensed.fov = THREE.MathUtils.damp(lensed.fov, lens.current + RUSH * Math.min(1, s.speed / 16), 3, dt)
    lensed.updateProjectionMatrix()
    setLayer('runners', s.air > 0 ? 0 : Math.min(0.5, s.speed * 0.03))
    if (!going) onStop(s)
  })
}

/** How far either side of the sledge the start's two poles stand */
const GATE = 1.15

/** The two poles the run starts between, each stood on the snow where it is */
function gateGeometry(): THREE.BufferGeometry {
  const posts = [-1, 1].map((side) => {
    const [x, z] = [TOP.x + Math.cos(TOP.yaw) * GATE * side, TOP.z - Math.sin(TOP.yaw) * GATE * side]
    return mergeFine(markerParts(side)).translate(x, groundAt(x, z), z)
  })
  return mergeGeometries(posts)
}

/** What the sledge and the start are drawn with: the sledge in its own space, since it moves */
function useLooks() {
  const scans = useScans()
  return useMemo(() => ({ sledge: fineLook({ scans, own: true, key: 'sledge' }), gate: fineLook({ scans, key: 'sledge' }) }), [scans])
}

/** A sledge at the top of the hill. Where it stops it stays, until it is pulled back up. */
export function SledgeRide() {
  const group = useRef<THREE.Group>(null)
  const sledge = useRef<Sledge | null>(null)
  const [rest, setRest] = useState(TOP)
  const riding = useSceneStore((s) => s.sledging)
  const atTop = rest === TOP
  const get = useThree((s) => s.get)
  const looks = useLooks()
  const shapes = useMemo(() => ({ sledge: mergeFine(sledgeParts()), gate: gateGeometry() }), [])
  // Handed over as props, so nobody else frees them when the sledge is put away in the middle of a visit
  useEffect(() => () => Object.values(shapes).forEach((shape) => shape.dispose()), [shapes])
  const wooden = <mesh geometry={shapes.sledge} material={looks.sledge} castShadow receiveShadow />

  useRide(sledge, group, (s) => {
    setRest({ x: s.x, z: s.z, yaw: s.yaw })
    sceneStore.setState({ sledging: false })
  })

  useEffect(() => {
    if (group.current && !riding) lie(group.current, rest.x, groundAt(rest.x, rest.z), rest.z, rest.yaw)
  }, [rest, riding])

  const touch = useMemo<Touch>(() => {
    const ride = () => {
      sledge.current = new Sledge(rest.x, rest.z, rest.yaw)
      const { camera } = get()
      camera.rotation.set(-0.12, rest.yaw, 0, 'YXZ')
      sceneStore.setState({ sledging: true })
    }
    const pullUp = () => {
      // In the dark, as through the door: nobody wants to see the whole climb
      sceneStore.setState({ travelling: true })
      setTimeout(() => {
        const { camera } = get()
        camera.position.set(TOP.x + 1.6, groundAt(TOP.x + 1.6, TOP.z + 1.4) + 1.62, TOP.z + 1.4)
        setRest(TOP)
        sceneStore.setState({ travelling: false })
      }, 600)
    }
    return atTop ? { label: 'Sledge · ride down to the lake', fx: 'whoosh', act: ride } : { label: 'Sledge · pull it back up the hill', fx: 'crunchSnow', act: pullUp }
  }, [atTop, rest, get])

  return (
    <>
      <group ref={group}>{riding ? wooden : <Touchable touch={touch}>{wooden}</Touchable>}</group>
      <mesh geometry={shapes.gate} material={looks.gate} castShadow />
    </>
  )
}

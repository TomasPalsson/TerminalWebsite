'use client'

import React, { useEffect, useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import { meshesOf, useCreature } from '../creatures/models'
import { SEA_LEVEL } from '../terrain'
import { RIDING_LIGHT, boatGeometries, lightsGeometry } from './fishingBoatFittings'
import { beacon } from './fishingBoatLight'
import { ANCHOR, LENGTH, RODE, WATERLINE, ride, type Ride } from './fishingBoatSwell'
import { weathered } from './pierLook'

const POSE: Ride = { x: 0, y: 0, z: 0, yaw: 0, pitch: 0, roll: 0 }
/** Where the riding light is in the world, this frame: its halo and its road on the water are drawn from it */
const LIGHT = new THREE.Vector3(ANCHOR.x, SEA_LEVEL + 5, ANCHOR.z)
/** Everything she can reach on her chain fits in this ball: outside the picture, nothing of her is moved or drawn */
const SWING = new THREE.Sphere(new THREE.Vector3(ANCHOR.x, SEA_LEVEL + 2, ANCHOR.z), RODE + LENGTH + 2)
const FRUSTUM = new THREE.Frustum()
const SEEN = new THREE.Matrix4()

/**
 * Paint dulled by the night, wet to above the waterline, snow lying on the roof, the rails and the nets. Her side
 * away from the moon would be black against the water: it keeps a little of its own colour, as paint does under a
 * sky this bright.
 */
function skinOf(from: THREE.MeshStandardMaterial, i: number): THREE.MeshStandardMaterial {
  const skin = weathered(from, { tint: [1.7, 1.8, 1.9], snow: 0.62, waterline: WATERLINE, fitted: true }, `fishing-boat-${i}`)
  skin.emissiveMap = skin.map
  skin.emissive = new THREE.Color('#9db4cc')
  skin.emissiveIntensity = 0.14
  return skin
}

/** Puts her where the swell and her chain have her, and the light with her */
function settle(hull: THREE.Group, t: number) {
  ride(t, POSE)
  hull.position.set(POSE.x, SEA_LEVEL - WATERLINE + POSE.y, POSE.z)
  // Bow up is a turn backwards about x; starboard up a turn about z
  hull.rotation.set(-POSE.pitch, POSE.yaw, POSE.roll, 'YXZ')
  hull.updateMatrixWorld()
  LIGHT.set(...RIDING_LIGHT).applyMatrix4(hull.matrixWorld)
}

/**
 * A small wooden fishing boat riding at anchor in the bay east of the pier: a lamp left burning in the wheelhouse,
 * a riding light at the masthead, nets and floats on deck. She pitches and rolls on the swell and swings slowly on
 * her chain. Nobody can get out to her: she is there to be seen from the pier and the shore.
 */
export function FishingBoat() {
  const { scene } = useCreature('fishingBoat')
  const shapes = useMemo(() => boatGeometries(scene), [scene])
  const skins = useMemo(() => meshesOf(scene).map((mesh, i) => skinOf(mesh.material as THREE.MeshStandardMaterial, i)), [scene])
  const lights = useMemo(() => lightsGeometry(), [])
  const glow = useMemo(() => new THREE.MeshBasicMaterial({ vertexColors: true, toneMapped: false }), [])
  const light = useMemo(() => beacon(LIGHT), [])
  const hull = useRef<THREE.Group>(null)
  const beam = useRef<THREE.Object3D>(null)
  useEffect(
    () => () => {
      for (const thing of [...shapes, ...skins, lights, glow, light.geometry, light.material as THREE.Material]) thing.dispose()
    },
    [shapes, skins, lights, glow, light]
  )

  useFrame(({ camera, clock }) => {
    const g = hull.current
    if (!g) return
    FRUSTUM.setFromProjectionMatrix(SEEN.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse))
    const seen = FRUSTUM.intersectsSphere(SWING)
    g.visible = seen
    if (beam.current) beam.current.visible = seen
    if (seen) settle(g, clock.elapsedTime)
  })

  return (
    <>
      <group ref={hull} position={[ANCHOR.x, SEA_LEVEL - WATERLINE, ANCHOR.z + RODE + LENGTH / 2]} userData={{ moving: true }}>
        {shapes.map((shape, i) => (
          <mesh key={i} geometry={shape} material={skins[i]} raycast={() => null} />
        ))}
        <mesh geometry={lights} material={glow} raycast={() => null} />
      </group>
      <primitive ref={beam} object={light} />
    </>
  )
}

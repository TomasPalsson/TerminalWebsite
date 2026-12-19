'use client'

import React, { useEffect, useMemo, useRef } from 'react'
import { useTexture } from '@react-three/drei'
import { useFrame, useThree } from '@react-three/fiber'
import * as THREE from 'three'
import type { Exhibit } from './exhibits'
import { ROOM } from './exhibits'
import { Interactive } from './RoomExhibits'
import { reactions } from './reactions'
import { useReaction } from './useReaction'
import { TOUCH } from './touch/things'
import { Touchable } from './touch/Touchable'
import { seededRandom } from './random'
import { sceneStore, useSceneStore } from './sceneStore'
import { QUALITY } from './quality'
import { AuroraPanorama, MOUNTAINS_URL } from './aurora'
import { SKY_FRAG, SKY_VERT, SNOW_FRAG, SNOW_VERT } from './skyShaders'

/** Sky, mountains and fjord on a big plane outside; shaded per view ray, so its distance does not matter */
function Outside() {
  const quality = useSceneStore((s) => s.quality)
  const panorama = useMemo(() => new AuroraPanorama(QUALITY[quality].aurora), [quality])
  const mountains = useTexture(MOUNTAINS_URL)
  const uniforms = useMemo(
    () => ({ uTime: { value: 0 }, uAurora: { value: panorama.target.texture }, uMountains: { value: mountains } }),
    [panorama, mountains]
  )
  const material = useRef<THREE.ShaderMaterial>(null)

  useEffect(() => () => panorama.dispose(), [panorama])

  useFrame(({ gl, clock }) => {
    if (sceneStore.getState().place !== 'room') return
    // Start well into the cycle so the curtains are already developed
    const t = clock.getElapsedTime() + 40
    panorama.render(gl, t)
    if (material.current) material.current.uniforms.uTime.value = t
  })

  return (
    <mesh position={[0, 2, -14]} raycast={() => null}>
      <planeGeometry args={[80, 40]} />
      <shaderMaterial key={panorama.target.texture.uuid} ref={material} vertexShader={SKY_VERT} fragmentShader={SKY_FRAG} uniforms={uniforms} />
    </mesh>
  )
}

const SNOW_COUNT = 700
const SNOW_BOX = new THREE.Vector3(9, 5, 5)

/** Snow falling just outside the glass */
function Snow() {
  const dpr = useThree((s) => s.viewport.dpr)
  const height = useThree((s) => s.size.height)
  const material = useRef<THREE.ShaderMaterial>(null)
  const geometry = useMemo(() => {
    const random = seededRandom(7)
    const g = new THREE.BufferGeometry()
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(SNOW_COUNT * 3), 3))
    g.setAttribute('aSeed', new THREE.BufferAttribute(Float32Array.from({ length: SNOW_COUNT * 4 }, random), 4))
    return g
  }, [])
  const uniforms = useMemo(() => ({ uTime: { value: 0 }, uBox: { value: SNOW_BOX }, uPixelRatio: { value: 1 } }), [])

  useFrame(({ clock }) => {
    if (!material.current) return
    material.current.uniforms.uTime.value = clock.getElapsedTime()
    material.current.uniforms.uPixelRatio.value = (dpr * height) / 800
  })

  return (
    <points geometry={geometry} position={[0, 1, ROOM.minZ - 0.3 - SNOW_BOX.z / 2]} frustumCulled={false} raycast={() => null}>
      <shaderMaterial ref={material} vertexShader={SNOW_VERT} fragmentShader={SNOW_FRAG} uniforms={uniforms} transparent depthWrite={false} blending={THREE.AdditiveBlending} />
    </points>
  )
}

const STAR_SECONDS = 1.1

/** Crosses the sky whenever somebody touches the window */
function ShootingStar() {
  const streak = useRef<THREE.Mesh>(null)
  const since = useReaction('sky')
  useFrame(() => {
    if (!streak.current) return
    const k = since.current / STAR_SECONDS
    streak.current.visible = k < 1
    if (k >= 1) return
    // Each one takes another path
    const turn = (reactions.sky * 0.618) % 1
    streak.current.position.set(-3.4 + turn * 3 + k * 4.2, 3.9 - turn * 0.5 - k * 1.3, -8)
    streak.current.scale.set(Math.sin(k * Math.PI) * 1.5 + 0.01, 1, 1)
  })
  return (
    <mesh ref={streak} rotation={[0, 0, -0.3]} visible={false} raycast={() => null}>
      <planeGeometry args={[1, 0.016]} />
      <meshBasicMaterial color={[3, 3.4, 4]} toneMapped={false} transparent depthWrite={false} blending={THREE.AdditiveBlending} />
    </mesh>
  )
}

const FRAME = 0.045
const FRAME_DEPTH = 0.12

/** Panoramic window behind the desk: black steel mullions and Iceland outside */
export function NightWindow({ exhibit }: { exhibit: Exhibit }) {
  const [w, h] = exhibit.size
  const bars: [number, number, number, number][] = [
    [0, h / 2 - FRAME / 2, w, FRAME],
    [0, -h / 2 + FRAME / 2, w, FRAME],
    [-w / 2 + FRAME / 2, 0, FRAME, h],
    [w / 2 - FRAME / 2, 0, FRAME, h],
    [-w / 4, 0, FRAME * 0.6, h],
    [w / 4, 0, FRAME * 0.6, h],
  ]
  return (
    <>
      <Outside />
      <Snow />
      <ShootingStar />
      <Touchable touch={TOUCH.window} at={[exhibit.position[0], exhibit.position[1], exhibit.position[2] - 0.1]} size={[w, h, 0.02]} />
      <Interactive exhibit={exhibit}>
        {(highlighted) => (
          <group>
            {bars.map(([x, y, bw, bh], i) => (
              <mesh key={i} position={[x, y, -FRAME_DEPTH / 2]} castShadow receiveShadow>
                <boxGeometry args={[bw, bh, FRAME_DEPTH]} />
                <meshStandardMaterial color="#111317" metalness={0.7} roughness={0.42} emissive="#22c55e" emissiveIntensity={highlighted ? 0.05 : 0} />
              </mesh>
            ))}
            {/* Sill */}
            <mesh position={[0, -h / 2 - 0.015, -0.005]} castShadow receiveShadow>
              <boxGeometry args={[w + 0.1, 0.03, 0.12]} />
              <meshStandardMaterial color="#1a1512" roughness={0.5} />
            </mesh>
          </group>
        )}
      </Interactive>
    </>
  )
}

'use client'

import React, { useEffect, useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import { buildLabels } from './starHillLabels'
import { pickConstellation, targetLevel, type Dir } from './starHillLook'
import { labelMaterial, lineMaterial, makeSkyUniforms, starMaterial } from './starHillShaders'
import { drawn, tick } from './starHillShow'
import { newShoot, stepShoot, writeStreak } from './starHillShoot'
import { SHOOT_GROUP, SHOOT_POINTS, SKY_RADIUS, type SkyLayout } from './starHillSky'
import type { Constellation } from './starHillSkills'
import { seconds, sky } from './starHillState'

const LOOK: [number, number, number] = [0, 0, 1]
const HEADING = new THREE.Vector3()

const attribute = (data: Float32Array, size: number, dynamic = false) => {
  const a = new THREE.BufferAttribute(data, size)
  if (dynamic) a.setUsage(THREE.DynamicDrawUsage)
  return a
}

function starGeometry(L: SkyLayout) {
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', attribute(L.starPos.slice(), 3, true))
  g.setAttribute('aGroup', attribute(L.starGroup, 1))
  g.setAttribute('aSize', attribute(L.starSize.slice(), 1, true))
  g.setAttribute('aPhase', attribute(L.starPhase, 1))
  g.setAttribute('aDelay', attribute(L.starDelay, 1))
  g.setAttribute('aKind', attribute(L.starKind, 1))
  g.boundingSphere = new THREE.Sphere(new THREE.Vector3(), SKY_RADIUS * 2)
  return g
}

function lineGeometry(L: SkyLayout) {
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', attribute(L.linePos, 3))
  g.setAttribute('aT', attribute(L.lineT, 1))
  g.setAttribute('aGroup', attribute(L.lineGroup, 1))
  g.setAttribute('aDelay', attribute(L.lineDelay, 1))
  g.boundingSphere = new THREE.Sphere(new THREE.Vector3(), SKY_RADIUS * 2)
  return g
}

/** Everything the layer draws, made once per set of constellations */
function useSkyParts(list: readonly Constellation[], layout: SkyLayout) {
  const parts = useMemo(() => {
    const labels = buildLabels(list, layout)
    const uniforms = makeSkyUniforms(labels.texture)
    return {
      centres: layout.bases.map((b): Dir => b.centre),
      count: layout.bases.length,
      streakAt: layout.starCount - SHOOT_POINTS,
      uniforms,
      stars: starGeometry(layout),
      lines: lineGeometry(layout),
      labels: labels.geometry,
      atlas: labels.texture,
      starMat: starMaterial(uniforms),
      lineMat: lineMaterial(uniforms),
      labelMat: labelMaterial(uniforms),
    }
  }, [list, layout])
  useEffect(
    () => () => {
      const { stars, lines, labels, atlas, starMat, lineMat, labelMat } = parts
      ;[stars, lines, labels, atlas, starMat, lineMat, labelMat].forEach((p) => p.dispose())
    },
    [parts]
  )
  return parts
}

type Frame = { camera: THREE.Camera; gl: THREE.WebGLRenderer }
type Parts = ReturnType<typeof useSkyParts>

/** Steps the sky one frame: what shows, what is looked at, how bright each figure is */
function animate(p: Parts, run: { draw: number; was: boolean; shoot: ReturnType<typeof newShoot> }, { camera, gl }: Frame, delta: number) {
  const now = seconds()
  const showing = tick(sky.show, now)
  const u = p.uniforms
  if (showing && !run.was) run.draw = 0
  run.was = showing
  if (showing) run.draw = drawn(sky.show, now)
  u.uDraw.value = run.draw
  u.uFade.value = THREE.MathUtils.damp(u.uFade.value, showing ? 1 : 0, showing ? 2.5 : 1.6, delta)
  u.uPx.value = gl.getPixelRatio()

  camera.getWorldDirection(HEADING)
  LOOK[0] = HEADING.x
  LOOK[1] = HEADING.y
  LOOK[2] = HEADING.z
  sky.picked = pickConstellation(LOOK, p.centres, sky.picked)
  const level = u.uLevel.value
  for (let i = 0; i < p.count; i++) level[i] = THREE.MathUtils.damp(level[i], targetLevel(i, sky.picked, showing), 3.2, delta)
  level[SHOOT_GROUP] = 1

  stepShoot(run.shoot, now, showing && u.uFade.value > 0.6, Math.random)
  const { position, aSize } = p.stars.attributes
  writeStreak(run.shoot, now, position.array as Float32Array, aSize.array as Float32Array, p.streakAt, SHOOT_POINTS, SKY_RADIUS)
  position.needsUpdate = true
  aSize.needsUpdate = true
}

/**
 * The constellations: a group that sits on the camera at all times, so the figures are as far away as the real
 * ones. Stars, lines and writing are one draw call each, all animated by the shader.
 */
export function SkyLayer({ list, layout }: { list: readonly Constellation[]; layout: SkyLayout }) {
  const parts = useSkyParts(list, layout)
  const group = useRef<THREE.Group>(null)
  const lines = useRef<THREE.LineSegments>(null)
  const labels = useRef<THREE.Mesh>(null)
  const run = useRef({ draw: 0, was: false, shoot: newShoot(4) })
  useFrame((state, delta) => {
    const g = group.current
    if (!g) return
    // Follows the eyes, and keeps inside the far plane of whatever camera it is seen with
    g.position.copy(state.camera.position)
    const far = (state.camera as THREE.PerspectiveCamera).far
    g.scale.setScalar(Math.min(1, (far * 0.8) / SKY_RADIUS))
    animate(parts, run.current, state, Math.min(delta, 0.1))
    // Lines and writing are not drawn at all while the sky is quiet
    const on = parts.uniforms.uFade.value > 0.002
    if (lines.current) lines.current.visible = on
    if (labels.current) labels.current.visible = on
  })
  return (
    <group ref={group} renderOrder={5}>
      <points geometry={parts.stars} material={parts.starMat} frustumCulled={false} renderOrder={5} raycast={() => null} />
      <lineSegments ref={lines} visible={false} geometry={parts.lines} material={parts.lineMat} frustumCulled={false} renderOrder={5} raycast={() => null} />
      <mesh ref={labels} visible={false} geometry={parts.labels} material={parts.labelMat} frustumCulled={false} renderOrder={6} raycast={() => null} />
    </group>
  )
}

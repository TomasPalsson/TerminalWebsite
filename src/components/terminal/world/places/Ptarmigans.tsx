'use client'

import React, { useEffect, useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import { seededRandom } from '../../random'
import { useSceneStore } from '../../sceneStore'
import { meshesOf, plainGeometry, useCreature } from '../creatures/models'
import { thinned } from '../creatures/thrift'
import { shadowNear } from '../shade'
import { useTarget, type Target } from '../targets'
import { Covey, type CoveyEvent } from './ptarmigansCovey'
import { Flock } from './ptarmigansFlock'
import { FIRST } from './ptarmigansGround'
import { rattle, whirr } from './ptarmigansSound'
import { Stride, Tracks, trail } from './ptarmigansTracks'

const COUNT = 5
/** Lines of prints already in the snow where they are first found, and how many prints long each is */
const OLD_TRAILS = 4
const TRAIL_LENGTH = 40

/** The prints of a covey that has been feeding here a while */
function trodden(): Tracks {
  const tracks = new Tracks()
  const random = seededRandom(17)
  for (let i = 0; i < OLD_TRAILS; i++) for (const print of trail(FIRST, random, TRAIL_LENGTH)) tracks.stamp(print)
  return tracks
}

/** Turns what the covey just did into sound */
function react(e: CoveyEvent, covey: Covey, eye: THREE.Vector3) {
  const distance = Math.hypot(e.x - eye.x, e.z - eye.z)
  if (e.kind === 'whirr') whirr(distance, covey.birds.length)
  if (e.kind === 'croak') rattle(distance, 0.94 + e.bird * 0.04)
}

/**
 * Rjúpur: a covey of rock ptarmigans in their winter white on the open snow by the way to the star hill. Hard to see
 * until you are almost on them; then they go up all together, whirring, and come down again further off.
 */
export function Ptarmigans() {
  const model = useCreature('ptarmigan')
  const covey = useMemo(() => new Covey(5, COUNT), [])
  const flock = useMemo(() => {
    const from = meshesOf(model.scene)[0]
    return new Flock(plainGeometry(from), (from.material as THREE.MeshStandardMaterial).map, COUNT)
  }, [model])
  const target = useMemo<Target>(() => ({ at: new THREE.Vector3(FIRST.x, covey.birds[0].y, FIRST.z), r: 3.2, hit: () => covey.startle() }), [covey])
  const tracks = useMemo(() => trodden(), [])
  const stride = useMemo(() => new Stride(COUNT), [])
  const wait = useRef(0)
  // A phone keeps a smaller covey: the rest are there in mind, to be counted and heard, and not drawn
  const shown = useSceneStore((s) => thinned(COUNT, s.quality))
  useTarget(target)

  useEffect(() => () => flock.dispose(), [flock])
  useEffect(() => () => tracks.dispose(), [tracks])

  useFrame(({ camera }, delta) => {
    // Far off and at peace nobody can tell how often they are moved
    const far = !covey.flushed && Math.hypot(camera.position.x - covey.site.x, camera.position.z - covey.site.z) > 60
    // Birds a hand high throw a shadow worth drawing only for a walker who is near them
    flock.shade(shadowNear(camera.position, covey.site.x, covey.site.z, 4, 0.35))
    wait.current += Math.min(delta, 0.5)
    if (far && wait.current < 0.25) return
    covey.step(wait.current, camera.position)
    wait.current = 0
    for (const e of covey.events.splice(0)) react(e, covey, camera.position)
    flock.show(covey.birds, shown)
    covey.birds.forEach((b, i) => {
      if (b.aloft || i >= shown) return stride.lift(i)
      const print = stride.step(i, b)
      if (print) tracks.stamp(print)
    })
    if (!covey.flushed) target.at.set(covey.site.x, covey.birds[0].y + 0.15, covey.site.z)
  })

  return (
    <>
      <primitive object={flock.bodies.mesh} />
      <primitive object={flock.wings.mesh} />
      <primitive object={tracks.mesh} />
    </>
  )
}

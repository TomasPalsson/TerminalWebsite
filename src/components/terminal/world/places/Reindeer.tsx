'use client'

import React, { useEffect, useMemo } from 'react'
import { useFrame, type RootState } from '@react-three/fiber'
import * as THREE from 'three'
import { seededRandom } from '../../random'
import { sceneStore, useSceneStore } from '../../sceneStore'
import { useCreature } from '../creatures/models'
import { viewFrom } from '../creatures/sight'
import { Pacer, thinned } from '../creatures/thrift'
import { Steam, SteamSim, type Breather } from './horsesSteam'
import { ReindeerBody, standing } from './reindeerBody'
import { LOOKS } from './reindeerCoat'
import { HOME, openGround } from './reindeerGround'
import { Herd } from './reindeerHerd'
import { click, grunt, nearness } from './reindeerSound'
import { Tracks, trodden } from './reindeerTracks'

type Model = Parameters<typeof standing>[0]

/** Everything that is built once and only ever changes by what the frame loop writes into it */
function createHerd(model: Model) {
  const clips = standing(model)
  const bodies = LOOKS.map((look, i) => new ReindeerBody(model, clips, look, i + 1))
  const breathers: Breather[] = bodies.map((body) => ({ nose: body.nose, ahead: body.ahead, speed: 0 }))
  const tracks = new Tracks()
  for (const print of trodden(HOME, seededRandom(31), openGround)) tracks.stamp(print)
  return { bodies, breathers, tracks, rest: new Pacer(), herd: new Herd(LOOKS.length, seededRandom(23)), steam: new SteamSim(LOOKS.length) }
}
type Built = ReturnType<typeof createHerd>

/** What the herd is heard to do: a grunt as it moves off, and the clicking of its feet */
function listen(b: Built, eye: THREE.Vector3) {
  const on = sceneStore.getState().sound
  for (const event of b.herd.events.splice(0)) {
    const deer = b.herd.deer[event.deer]
    if (on) grunt(nearness(Math.hypot(deer.x - eye.x, deer.z - eye.z)))
  }
  let clicked = false
  b.bodies.forEach((body, i) => {
    for (let k = 0; k < body.trod; k++) {
      const tread = body.treads[k]
      b.tracks.stamp(tread)
      // One click a frame is all an ear can tell apart
      if (!on || clicked || !tread.fore) continue
      click(nearness(Math.hypot(tread.x - eye.x, tread.z - eye.z)), 0.9 + i * 0.05)
      clicked = true
    }
  })
}

/** Far off and at peace nobody can tell how often they are moved: from this many metres, no more than every so many seconds */
const AT_PEACE = { from: 70, every: 0.2 }
/** Where the breath of an animal that is not shown is let out: under the ground */
const NOWHERE = -500

/**
 * One frame of the herd: what it does, how each animal is posed, its breath, its prints and its sounds. The first
 * `shown` are there to be seen. Each is posed with the seconds it is owed when it is looked at, every few frames from
 * far off, and only moved while it is out of sight.
 */
function advance(b: Built, state: RootState, dt: number, shown: number) {
  const eye = state.camera.position
  const t = state.clock.elapsedTime
  const view = viewFrom(state.camera)
  b.herd.step(dt, eye)
  b.herd.deer.forEach((deer, i) => {
    const body = b.bodies[i]
    body.root.visible = i < shown
    body.trod = 0
    if (!body.root.visible) return void (body.nose.y = NOWHERE)
    const due = body.watch.take(view, dt)
    if (due > 0) body.pose(deer, Math.min(due, 0.25), t)
    else if (!body.watch.seen) body.move(deer)
    b.breathers[i].speed = deer.speed
  })
  listen(b, eye)
  const lens = state.camera as THREE.PerspectiveCamera
  b.steam.update(t, dt, b.breathers, state.size.height * state.gl.getPixelRatio() * 0.5 * lens.projectionMatrix.elements[5])
}

/**
 * Hreindýr: a small herd of wild reindeer on the hill south of the wood, as they live in the east of Iceland. They
 * graze, scraping the snow away with a fore hoof; they watch whoever comes in sight, and move off, at a walk and then
 * a trot, before anybody gets near. Left alone they settle, and in time go back up the hill.
 */
export function Reindeer() {
  const model = useCreature('reindeer')
  const built = useMemo(() => createHerd(model), [model])
  // A phone keeps a smaller herd: the bull and the first cows
  const shown = useSceneStore((s) => thinned(LOOKS.length, s.quality))

  useEffect(
    () => () => {
      for (const body of built.bodies) body.dispose()
      built.tracks.dispose()
      built.steam.geometry.dispose()
      built.steam.material.dispose()
    },
    [built]
  )

  useFrame((state, delta) => {
    // Far off and at peace the whole herd, mind and body, is left alone between whiles
    const { site, mood } = built.herd
    const far = mood === 'calm' && Math.hypot(state.camera.position.x - site.x, state.camera.position.z - site.z) > AT_PEACE.from
    const dt = built.rest.take(Math.min(delta, 0.25), far ? AT_PEACE.every : 0)
    if (dt > 0) advance(built, state, dt, shown)
  })

  return (
    <>
      {built.bodies.map((body) => (
        <primitive key={body.look.name} object={body.root} />
      ))}
      <Steam sim={built.steam} />
      <primitive object={built.tracks.mesh} />
    </>
  )
}

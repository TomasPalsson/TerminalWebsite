'use client'

import React, { Suspense, useEffect, useLayoutEffect, useRef } from 'react'
import { useTexture } from '@react-three/drei'
import { useFrame, useThree } from '@react-three/fiber'
import * as THREE from 'three'
import { Heavens, Snowfall, Water, WorldLight } from './Atmosphere'
import { PlaceContext, arrived } from './place'
import { PLACES_ON_STAGE } from './places'
import { NEEDLES_URL } from './places/woodNeedles'
import { Footprints } from './Footprints'
import { HiddenLights } from './HiddenLights'
import { Lake } from './Lake'
import { Terrain } from './Land'
import { Signpost } from './Signpost'
import { SledgeRide } from './SledgeRide'
import { Snowballs } from './Snowballs'
import { Snowmen } from './Snowmen'
import { WorldSound } from './WorldSound'
import { coverPlaces, useScans } from './scans'
import { backstage, noteBuilt, type Progress } from './staging'
import { strike } from './strike'
import { compileInDark, warmPiece } from './warmUp'
import { whereabouts } from './whereabouts'
import { worldUniforms } from './worldUniforms'

const FOG = { color: '#0b1d24', near: 30, far: 260 } as const
const FAR = 1600
/** How much of the room's surroundings still glows on things out here */
const GLOW = 0.12

const GAZE = new THREE.Euler(0, 0, 0, 'YXZ')

/** Lends the scene outdoor fog and eyesight, and gives the room's back on leaving */
function OutdoorView() {
  const get = useThree((s) => s.get)
  // With the frame below, not after it: a frame drawn before this ran would leave the night's fog to be taken for the room's
  useLayoutEffect(() => {
    const { scene, camera } = get()
    const fog = scene.fog as THREE.Fog | null
    const lens = camera as THREE.PerspectiveCamera
    const before = { color: fog?.color.clone(), near: fog?.near ?? 1, far: fog?.far ?? 100, sight: lens.far, glow: scene.environmentIntensity }
    fog?.color.set(FOG.color)
    if (fog) Object.assign(fog, { near: FOG.near, far: FOG.far })
    scene.environmentIntensity = GLOW
    lens.far = FAR
    lens.updateProjectionMatrix()
    return () => {
      if (fog && before.color) {
        fog.color.copy(before.color)
        Object.assign(fog, { near: before.near, far: before.far })
      }
      scene.environmentIntensity = before.glow
      lens.far = before.sight
      lens.updateProjectionMatrix()
    }
  }, [get])
  useFrame(({ scene, camera }) => {
    GAZE.setFromQuaternion(camera.quaternion)
    whereabouts.x = camera.position.x
    whereabouts.z = camera.position.z
    whereabouts.yaw = GAZE.y
    // Held every frame: the room sets its own glow again whenever its lighting is drawn up anew
    scene.environmentIntensity = GLOW
    // Far things fade into whatever the sky is doing
    const tint = worldUniforms.uAuroraTint.value
    ;(scene.fog as THREE.Fog | null)?.color.setRGB(0.018 + tint.r * 0.04, 0.045 + tint.g * 0.06, 0.07 + tint.b * 0.05)
  })
  return null
}

type Stage = React.RefObject<THREE.Group | null>
/** Whether the curtain has gone up: whatever arrives after that has to ready itself */
const curtain = { up: false }

/** Everything that is there is readied at once. Then a few frames for the textures, and the screen opens. */
function useCurtainUp(stage: Stage) {
  const scans = useScans()
  const get = useThree((s) => s.get)
  const frames = useRef(-1)
  useEffect(() => {
    const group = stage.current
    if (!group?.parent) return
    const wings = group.parent
    coverPlaces(group, scans)
    const ready = compileInDark(get(), group)
    curtain.up = true
    let gone = false
    void ready.then(() => {
      if (gone) return
      wings.visible = true
      frames.current = 0
    })
    return () => {
      gone = true
      curtain.up = false
      frames.current = -1
    }
  }, [get, stage, scans])
  useFrame(() => {
    if (frames.current < 0) return
    frames.current += 1
    if (frames.current === 6) arrived()
  })
}

function CurtainUp({ stage }: { stage: Stage }) {
  useCurtainUp(stage)
  return null
}

/**
 * Stands behind a place and appears with it. A place whose animal was still on its way when the curtain rose is
 * readied by itself and shown when that is done, so nobody waits in the dark for the slowest download.
 */
function Latecomer({ id, stage }: { id: string; stage: Stage }) {
  const scans = useScans()
  const get = useThree((s) => s.get)
  useLayoutEffect(() => {
    const place = stage.current?.getObjectByName(id)
    if (!curtain.up || !stage.current || !place) return
    place.visible = false
    coverPlaces(stage.current, scans)
    void compileInDark(get(), place).then(() => {
      place.visible = true
    })
    return () => {
      place.visible = true
    }
  }, [get, id, stage, scans])
  return null
}

/** Land, sea and sky */
const Basics = React.memo(function Basics() {
  return (
    <group name="basics">
      <OutdoorView />
      <WorldLight />
      <Heavens />
      <Terrain />
      <Water />
      <Snowfall />
    </group>
  )
})

/** Land, sea and sky, without anything on them */
export function Wilderness({ children }: { children?: React.ReactNode }) {
  return (
    <PlaceContext.Provider value="world">
      <Basics />
      {children}
    </PlaceContext.Provider>
  )
}

/** What lies about between the places */
const Extras = React.memo(function Extras() {
  return (
    <group name="extras">
      <Footprints />
      <Lake />
      <group name="signpost">
        <Signpost />
      </group>
      <Snowmen />
      <SledgeRide />
      <Snowballs />
      <HiddenLights />
      <WorldSound />
    </group>
  )
})

/** One place, appearing by itself when what it downloads has come */
const Place = React.memo(function Place({ id, stage }: { id: string; stage: Stage }) {
  const Part = PARTS[id]
  return (
    <group name={id}>
      <Suspense fallback={null}>
        <Part />
        <Latecomer id={id} stage={stage} />
      </Suspense>
    </group>
  )
})

const PARTS = Object.fromEntries(PLACES_ON_STAGE)
// The one picture a place waits for that is not asked for with the rest (see loadWorld)
useTexture.preload(NEEDLES_URL)
/** The world comes in pieces, each a group on the stage: land, sea and sky; what lies about; then each place */
const PIECES = ['basics', 'extras', ...PLACES_ON_STAGE.map(([id]) => id)]
backstage.total = PIECES.length

backstage.warm = (three, wings, piece, scans) => {
  const stage = wings.children[0]
  const part = stage?.children.find((child) => child.name === PIECES[piece - 1])
  if (part) warmPiece(three, stage, part, scans)
}

/**
 * Drawn up after the pieces asked for, so having got here says they have been put together. Said while drawing, not
 * in an effect: asleep behind the door, the world runs none.
 */
function Built({ pieces, progress }: { pieces: number; progress: Progress }) {
  noteBuilt(progress, pieces, useScans())
  return null
}

/**
 * Everything behind the door, or the first `upTo` pieces of it while it is being built ahead of time (see Backstage).
 * Out of sight until it is ready to be looked at.
 */
export default function World({ upTo = PIECES.length, progress }: { upTo?: number; progress?: Progress }) {
  const stage = useRef<THREE.Group>(null)
  // A layout effect is undone while the stage still stands; by the time a plain one is, React has cleared it
  useLayoutEffect(() => {
    const standing = stage.current
    return () => {
      if (standing) strike(standing)
    }
  }, [])
  return (
    <group visible={false}>
      <group ref={stage}>
        <Suspense fallback={null}>
          <Wilderness>
            {upTo >= 2 && <Extras />}
            {PLACES_ON_STAGE.slice(0, Math.max(0, upTo - 2)).map(([id]) => (
              <Place key={id} id={id} stage={stage} />
            ))}
          </Wilderness>
          {progress && <Built pieces={Math.min(upTo, PIECES.length)} progress={progress} />}
          {upTo >= PIECES.length && <CurtainUp stage={stage} />}
        </Suspense>
      </group>
    </group>
  )
}

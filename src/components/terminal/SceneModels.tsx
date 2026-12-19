'use client'

import React, { use, useMemo } from 'react'
import { useGLTF } from '@react-three/drei'
import type { ThreeElements } from '@react-three/fiber'
import * as THREE from 'three'
import { ROOM } from './exhibits'
import { MODEL_TOUCH } from './touch/things'
import { Touchable } from './touch/Touchable'
import { RACK_HEIGHT } from './room/ServerRack'
import { versioned } from '../../utils/assetVersions'
import { roomLoadWait } from './roomLoads'

/** CC0 models from Poly Haven, compressed with meshopt + webp (see public/models/CREDITS.md); asked for by `versioned` */
const MODELS = {
  // Baked by scripts/bake-models.mjs
  scope: '/models/scope.glb',
  notebook: '/models/notebook.glb',
  notebook_closed: '/models/notebook_closed.glb',
  encyclopedia: '/models/encyclopedia.glb',
  frame_dark: '/models/frame_dark.glb',
  frame_light: '/models/frame_light.glb',
  pencil_cup: '/models/pencil_cup.glb',
  circuit_board: '/models/circuit_board.glb',
  multimeter: '/models/multimeter.glb',
  screwdriver: '/models/screwdriver.glb',
  spectacles: '/models/spectacles.glb',
  watch: '/models/watch.glb',
  gamepad: '/models/gamepad.glb',
  thermos: '/models/thermos.glb',
  cine_camera: '/models/cine_camera.glb',
  sideboard: '/models/sideboard.glb',
  television: '/models/television.glb',
  sofa: '/models/sofa.glb',
  pillow: '/models/pillow.glb',
  coffee_table: '/models/coffee_table.glb',
  chess: '/models/chess.glb',
  ukulele: '/models/ukulele.glb',
  steel_shelves: '/models/steel_shelves.glb',
  cardboard_box: '/models/cardboard_box.glb',
  suitcase: '/models/suitcase.glb',
  alarm_clock: '/models/alarm_clock.glb',
  microscope: '/models/microscope.glb',
  tall_table: '/models/tall_table.glb',
  vase: '/models/vase.glb',
  moon_rock: '/models/moon_rock.glb',
  croissant: '/models/croissant.glb',
  pipe_lamp: '/models/pipe_lamp.glb',
  horse: '/models/horse.glb',
  projector: '/models/projector.glb',
  wall_phone: '/models/wall_phone.glb',
  lamp: '/models/desk_lamp_arm_01.glb',
  pendant: '/models/hanging_industrial_lamp.glb',
  chair: '/models/lounge_chair.glb',
  plant: '/models/floor_plant.glb',
  succulent: '/models/succulent.glb',
  boombox: '/models/boombox.glb',
  camera: '/models/camera_01.glb',
  cassette: '/models/portable_cassette_player.glb',
  cat: '/models/cat.glb',
} as const

export type ModelName = keyof typeof MODELS

/** Real refraction redraws the whole scene behind the glass; a faint film reads the same at this size */
function cheapGlass(material: THREE.Material): THREE.Material {
  const refracts = material instanceof THREE.MeshPhysicalMaterial && material.transmission > 0
  if (!refracts && !material.name.endsWith('_glass')) return material
  return new THREE.MeshStandardMaterial({ name: material.name, color: '#ffffff', roughness: 0.1, transparent: true, opacity: 0.14, depthWrite: false })
}

/** A placed copy of a model with shadows on */
export function Model({ name, ...group }: { name: ModelName } & ThreeElements['group']) {
  const path = versioned(MODELS[name])
  // Not begun before the walker went outdoors: waits for them to come back in (see roomLoads)
  const wait = roomLoadWait(path)
  if (wait) use(wait)
  // The second argument turns Draco off so no decoder is fetched from a CDN; meshopt ships with drei
  const { scene } = useGLTF(path, false)
  const copy = useMemo(() => {
    const root = scene.clone(true)
    root.traverse((obj) => {
      const mesh = obj as THREE.Mesh
      if (!mesh.isMesh) return
      mesh.material = Array.isArray(mesh.material) ? mesh.material.map(cheapGlass) : cheapGlass(mesh.material)
      obj.castShadow = true
      obj.receiveShadow = true
    })
    return root
  }, [scene])
  return (
    <group {...group}>
      <primitive object={copy} />
    </group>
  )
}

/** Greenery by the desk, plus the corners you only reach on foot: nobody walks on a phone, so it skips that download */
export function Furniture({ corners }: { corners: boolean }) {
  const y = ROOM.floorY
  const plant = (
    <Touchable touch={MODEL_TOUCH.plant!} at={[-2.62, y, -0.22]}>
      <Model name="plant" rotation={[0, 0.6, 0]} scale={1.25} />
    </Touchable>
  )
  if (!corners) return plant
  return (
    <>
      {plant}
      <Touchable touch={MODEL_TOUCH.chair!} at={[2.25, y, 4.3]}>
        <Model name="chair" rotation={[0, -2.5, 0]} />
      </Touchable>
      <Touchable touch={MODEL_TOUCH.boombox!} at={[2.74, y + RACK_HEIGHT, -0.42]}>
        <Model name="boombox" rotation={[0, -0.4, 0]} scale={0.72} />
      </Touchable>
    </>
  )
}

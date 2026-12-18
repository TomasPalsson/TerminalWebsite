'use client'

import React, { useMemo } from 'react'
import { useTexture } from '@react-three/drei'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import { Touchable } from '../../touch/Touchable'
import type { Touch } from '../../touch/touches'
import { useSolids } from '../colliders'
import { useCreature } from '../creatures/models'
import { keep } from '../strike'
import { groundAt } from '../terrain'
import { sceneStore } from '../../sceneStore'
import { START, plant, furnish, solidsOf, tracks } from './woodBuild'
import { layoutWood } from './woodLayout'
import { REACH, Thinning } from './woodLod'
import { NEEDLES_URL, dressNeedles } from './woodNeedles'
import { Owl } from './woodOwl'
import { crownsOf } from './woodOwlWay'
import { Powder } from './woodPowder'
import { Shaker } from './woodShake'
import { rocksMeshes, stumpsStand } from './woodStones'

const TRUNK: [number, number, number] = [1.5, 3.2, 1.5]
/** The owl who lives nearest the middle of the path */
const HOME = 1
const SIZE = new THREE.Vector2()

/** A few trees by the path that give up their snow when touched */
function Shakeable({ x, y, z, touch }: { x: number; y: number; z: number; touch: Touch }) {
  return <Touchable touch={touch} at={[x, y + 1.6, z]} size={TRUNK} />
}

/** The wood by the farm road and the elf rock, and the lone trees, rocks, stumps and bushes over the land */
export function Wood() {
  const needles = keep(useTexture(NEEDLES_URL, dressNeedles))
  const { scene: rocks } = useCreature('rocks')
  const { scene: stump } = useCreature('stump')
  const world = useMemo(() => {
    const layout = layoutWood()
    const planted = plant(needles, layout)
    const powder = new Powder()
    const shaker = new Shaker(planted.targets, planted.crowns, powder)
    const touches = planted.shakeAt.map((_, i): Touch => ({ label: 'Spruce · shake off the snow', fx: 'leaves', act: () => shaker.shake(i) }))
    const stumps = stumpsStand(stump, layout.stumps)
    const prints = tracks(needles, layout)
    stumps.stand.deal(START[0], START[1], REACH.high)
    const props = [furnish(needles, layout), ...prints.map((p) => p.mesh), ...rocksMeshes(rocks, layout.rocks), ...stumps.meshes]
    const thinning = new Thinning([...planted.stands, stumps.stand], prints)
    return { layout, planted, powder, shaker, touches, props, thinning, solids: solidsOf(layout), crowns: crownsOf(layout.trees, groundAt) }
  }, [needles, rocks, stump])
  useSolids(world.solids)
  useFrame((state, dt) => {
    const step = Math.min(dt, 0.05)
    world.shaker.step(step, state.clock.elapsedTime, state.camera.position)
    world.thinning.step(state.camera.position.x, state.camera.position.z, sceneStore.getState().quality)
    state.gl.getDrawingBufferSize(SIZE)
    world.powder.step(step, SIZE.y / (2 * Math.tan(THREE.MathUtils.degToRad((state.camera as THREE.PerspectiveCamera).fov) / 2)))
  })
  return (
    <>
      {world.planted.meshes.map((mesh) => (
        <primitive key={mesh.uuid} object={mesh} />
      ))}
      {world.props.map((mesh) => (
        <primitive key={mesh.uuid} object={mesh} />
      ))}
      <primitive object={world.powder.points} />
      {world.planted.shakeAt.map((at, i) => (
        <Shakeable key={i} {...at} touch={world.touches[i]} />
      ))}
      <Owl perches={world.layout.perches} start={HOME} crowns={world.crowns} />
    </>
  )
}

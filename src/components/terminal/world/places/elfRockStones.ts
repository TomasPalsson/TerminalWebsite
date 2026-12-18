import * as THREE from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import type { Vec3 } from './elfRockGeo'
import { rock } from './stoneSurface'

/**
 * The photographed stone of the elf rock (rocks.glb): broken lava lying against the foot and standing out of the
 * back of the smooth body, and the treads of the little stairs. All of it is drawn with the rock itself.
 */

/** A scanned rock in rock space: its middle, half its width, height and depth, its turn, and which of the scans */
export type Boulder = { at: Vec3; half: Vec3; yaw: number; tilt: number; which: number }

/**
 * Where they lie. The front, where the doors are, and the tops, where the chimneys stand, are left alone; every
 * one is on the ground the walker already goes round (see SOLIDS in ElfRock.tsx), or within a foot's length of it.
 */
export const BOULDERS: Boulder[] = [
  { at: [-1.15, 0.3, -0.95], half: [0.6, 0.5, 0.5], yaw: 0.6, tilt: 0.1, which: 0 },
  { at: [0.1, 0.34, -1.5], half: [0.72, 0.55, 0.5], yaw: 2.9, tilt: -0.08, which: 1 },
  { at: [1.25, 0.28, -0.8], half: [0.58, 0.48, 0.5], yaw: 4.4, tilt: 0.12, which: 2 },
  { at: [2.12, 0.14, 0.12], half: [0.36, 0.26, 0.32], yaw: 1.3, tilt: 0.05, which: 3 },
  { at: [-2.02, 0.15, -0.15], half: [0.36, 0.28, 0.34], yaw: 5.2, tilt: -0.1, which: 4 },
  { at: [2.12, 0.07, 0.8], half: [0.2, 0.13, 0.17], yaw: 0.4, tilt: 0, which: 5 },
  { at: [-2.2, 0.07, 0.72], half: [0.19, 0.12, 0.2], yaw: 2.2, tilt: 0, which: 0 },
  { at: [-0.75, 2.0, -1.28], half: [0.62, 0.55, 0.36], yaw: 3.3, tilt: 0.25, which: 3 },
  { at: [0.75, 1.25, -1.38], half: [0.7, 0.5, 0.38], yaw: 0.2, tilt: -0.2, which: 4 },
  { at: [1.75, 1.15, -0.55], half: [0.4, 0.42, 0.4], yaw: 1.9, tilt: 0.15, which: 1 },
  { at: [-1.9, 1.0, -0.35], half: [0.36, 0.4, 0.42], yaw: 4.0, tilt: -0.15, which: 2 },
]

const [TURN, MOVE] = [new THREE.Euler(), new THREE.Matrix4()]

/** The boulders, each where it lies; the ones as big as a person are rounded for being seen close (`fine`) */
export function boulderShapes(shapes: THREE.BufferGeometry[], fine = true): THREE.BufferGeometry[] {
  return BOULDERS.map(({ at, half, yaw, tilt, which }) =>
    rock(shapes, which, half, fine && half[0] > 0.5).applyMatrix4(MOVE.makeRotationFromEuler(TURN.set(tilt, yaw, tilt * 0.6)).setPosition(...at))
  )
}

/** Where one tread of the stairs sits on the wall: the middle of its top at the wall, the way the wall faces, how high the step is */
export type Tread = { at: Vec3; yaw: number; rise: number }

/** Half the width and depth of a tread, and how far its middle stands out from the wall */
const TREAD = { half: [0.115, 0.09], out: 0.062 }

/** A tread: a scanned stone sawn off level a little above its middle, so a foot the size of a thumbnail can stand on it */
export function treadShapes(shapes: THREE.BufferGeometry[], treads: Tread[]): THREE.BufferGeometry[] {
  return treads.map(({ at, yaw, rise }, i) => {
    const high = rise * 0.62
    const g = rock(shapes, i + 2, [TREAD.half[0], high, TREAD.half[1]])
    const { position, normal } = g.attributes
    const top = high * 0.45
    for (let k = 0; k < position.count; k++) {
      if (position.getY(k) < top) continue
      position.setY(k, top)
      normal.setXYZ(k, 0, 1, 0)
    }
    const lean = 0.05 * Math.sin(i * 3)
    return g.applyMatrix4(MOVE.makeRotationFromEuler(TURN.set(0, yaw + lean, 0)).setPosition(at[0] + Math.sin(yaw) * TREAD.out, at[1] + 0.008 - top, at[2] + Math.cos(yaw) * TREAD.out))
  })
}

/** One corner for every corner of every triangle, and `aLook` on it: where on the scans' own picture it lies, and whether it is a scan at all */
function looked(g: THREE.BufferGeometry, scanned: boolean): THREE.BufferGeometry {
  const flat = g.index ? g.toNonIndexed() : g.clone()
  const { position, uv } = flat.attributes
  const look = new Float32Array(position.count * 3)
  if (scanned) for (let i = 0; i < position.count; i++) look.set([uv.getX(i), uv.getY(i), 1], i * 3)
  flat.setAttribute('aLook', new THREE.BufferAttribute(look, 3))
  Object.keys(flat.attributes).forEach((name) => !['position', 'normal', 'aLook'].includes(name) && flat.deleteAttribute(name))
  return flat
}

/** The rock's own skin and the scanned stones as one geometry, for one draw call */
export function withStones(skin: THREE.BufferGeometry, stones: THREE.BufferGeometry[]): THREE.BufferGeometry {
  return mergeGeometries([looked(skin, false), ...stones.map((s) => looked(s, true))])
}

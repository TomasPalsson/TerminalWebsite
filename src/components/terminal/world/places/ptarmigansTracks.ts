import * as THREE from 'three'
import { groundAt, slopeAt } from '../terrain'
import type { Spot } from './ptarmigansGround'

/**
 * The tracks ptarmigans leave: small three-toed prints one before the other in a wandering line. There are some in
 * the snow where the covey is first found, which is how a walker who looks down knows to look up; and every bird
 * that walks leaves more. The oldest fill with snow.
 */

export const PRINTS = 260
/** Metres from one print to the next, and how far either side of its line a foot is set down */
export const PACE = 0.075
const STRADDLE = 0.016

export type Print = { x: number; z: number; yaw: number }

/** A foot: three toes forward and a spur behind, dark in the hollow */
function footTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = 64
  const ctx = canvas.getContext('2d')!
  ctx.filter = 'blur(1.5px)'
  ctx.strokeStyle = 'rgba(12, 26, 46, 0.85)'
  ctx.lineCap = 'round'
  ctx.lineWidth = 7
  // Drawn with the toes towards the top, which is forward once the print lies on the snow
  for (const [x, y] of [[32, 6], [9, 18], [55, 18], [32, 58]]) {
    ctx.beginPath()
    ctx.moveTo(32, 40)
    ctx.lineTo(x, y)
    ctx.stroke()
  }
  return new THREE.CanvasTexture(canvas)
}

/**
 * The prints a bird left wandering about a patch before anybody came: `count` of them, a pace apart, left foot and
 * right by turns, turning a little at every step and back towards the middle when it has strayed `reach` from it.
 */
export function trail(middle: Spot, random: () => number, count: number, reach = 3): Print[] {
  const prints: Print[] = []
  let [x, z, yaw] = [middle.x + (random() - 0.5) * reach, middle.z + (random() - 0.5) * reach, random() * Math.PI * 2]
  for (let i = 0; i < count; i++) {
    const home = Math.atan2(middle.x - x, middle.z - z)
    const strayed = Math.hypot(x - middle.x, z - middle.z) > reach
    yaw += strayed ? Math.atan2(Math.sin(home - yaw), Math.cos(home - yaw)) * 0.3 : (random() - 0.5) * 0.5
    x += Math.sin(yaw) * PACE
    z += Math.cos(yaw) * PACE
    prints.push(footOf({ x, z, yaw }, i % 2 === 0))
  }
  return prints
}

/** Where the left or right foot comes down for a bird that stands here, facing this way */
function footOf(at: Print, left: boolean): Print {
  const side = left ? STRADDLE : -STRADDLE
  return { x: at.x + Math.cos(at.yaw) * side, z: at.z - Math.sin(at.yaw) * side, yaw: at.yaw + (left ? 0.2 : -0.2) }
}

/** Remembers where each bird last put a foot down, and says when it has gone far enough to put down the next */
export class Stride {
  private readonly last: ({ x: number; z: number; left: boolean } | null)[]

  constructor(birds: number) {
    this.last = new Array(birds).fill(null)
  }

  /** A bird on the wing leaves nothing, and starts afresh where it comes down */
  lift(bird: number) {
    this.last[bird] = null
  }

  /** The print bird number `bird` makes now, standing at `at`, if it makes one */
  step(bird: number, at: Print): Print | null {
    const was = this.last[bird]
    if (was && Math.hypot(at.x - was.x, at.z - was.z) < PACE) return null
    const left = was ? !was.left : bird % 2 === 0
    this.last[bird] = { x: at.x, z: at.z, left }
    return footOf(at, left)
  }
}

const UP = new THREE.Vector3(0, 1, 0)
const [POSE, NORMAL, TILT] = [new THREE.Object3D(), new THREE.Vector3(), new THREE.Quaternion()]

/** All the prints as one draw call: lay one with `stamp`; when there are too many the oldest goes */
export class Tracks {
  readonly mesh: THREE.InstancedMesh
  private next = 0

  constructor() {
    const geometry = new THREE.PlaneGeometry(0.055, 0.065).rotateX(-Math.PI / 2).rotateY(Math.PI)
    const material = new THREE.MeshBasicMaterial({ map: footTexture(), transparent: true, depthWrite: false, opacity: 0.6, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 })
    this.mesh = new THREE.InstancedMesh(geometry, material, PRINTS)
    this.mesh.count = 0
    this.mesh.frustumCulled = false
    this.mesh.raycast = () => null
  }

  stamp(print: Print) {
    const [dx, dz] = slopeAt(print.x, print.z, 0.2)
    TILT.setFromUnitVectors(UP, NORMAL.set(-dx, 1, -dz).normalize())
    POSE.position.set(print.x, groundAt(print.x, print.z) + 0.01, print.z)
    POSE.quaternion.setFromAxisAngle(UP, print.yaw).premultiply(TILT)
    POSE.updateMatrix()
    this.mesh.setMatrixAt(this.next % PRINTS, POSE.matrix)
    this.next += 1
    this.mesh.count = Math.min(PRINTS, this.next)
    this.mesh.instanceMatrix.needsUpdate = true
  }

  dispose() {
    this.mesh.geometry.dispose()
    const material = this.mesh.material as THREE.MeshBasicMaterial
    material.map?.dispose()
    material.dispose()
  }
}

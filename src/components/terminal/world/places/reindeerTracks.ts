import * as THREE from 'three'
import { groundAt, slopeAt } from '../terrain'
import type { Spot } from './reindeerGround'

/**
 * The prints reindeer leave: two broad crescents side by side, wider than long, for a hoof made to carry its owner
 * over snow. The ground where the herd has been feeding is trodden with them, and every hoof that comes down adds one.
 */

export const PRINTS = 420
/** How much trodden snow there is at home before anybody comes */
const OLD = 150

export type Print = { x: number; z: number; yaw: number }

/** A cloven hoof, toes towards the top, dark in the hollow */
function hoofTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = 64
  const ctx = canvas.getContext('2d')!
  ctx.filter = 'blur(2px)'
  ctx.fillStyle = 'rgba(10, 24, 44, 0.9)'
  for (const side of [-1, 1]) {
    ctx.beginPath()
    ctx.ellipse(32 + side * 13, 32, 10, 22, side * 0.22, 0, Math.PI * 2)
    ctx.fill()
  }
  return new THREE.CanvasTexture(canvas)
}

/**
 * Where the herd trod while it fed about `middle`: short wandering lines of prints, a step apart, `count` in all.
 * Every one is on ground `open` allows.
 */
export function trodden(middle: Spot, random: () => number, open: (x: number, z: number) => boolean, count = OLD, reach = 7): Print[] {
  const prints: Print[] = []
  let [x, z, yaw, left] = [middle.x, middle.z, 0, 0]
  for (let tries = 0; prints.length < count && tries < count * 4; tries++) {
    if (left <= 0) {
      const [a, r] = [random() * Math.PI * 2, Math.sqrt(random()) * reach]
      ;[x, z, yaw, left] = [middle.x + Math.sin(a) * r, middle.z + Math.cos(a) * r, random() * Math.PI * 2, 6 + Math.floor(random() * 10)]
    }
    yaw += (random() - 0.5) * 0.5
    x += Math.sin(yaw) * 0.32
    z += Math.cos(yaw) * 0.32
    left -= 1
    const side = left % 2 ? 0.09 : -0.09
    const print = { x: x + Math.cos(yaw) * side, z: z - Math.sin(yaw) * side, yaw }
    if (open(print.x, print.z)) prints.push(print)
    else left = 0
  }
  return prints
}

const UP = new THREE.Vector3(0, 1, 0)
/** A print reaches this far from its middle, metres */
const REACH = 0.1
const [POSE, NORMAL, TILT] = [new THREE.Object3D(), new THREE.Vector3(), new THREE.Quaternion()]

/** All the prints as one draw call: lay one with `stamp`; when there are too many the oldest goes */
export class Tracks {
  readonly mesh: THREE.InstancedMesh
  private next = 0

  constructor() {
    const geometry = new THREE.PlaneGeometry(0.13, 0.12).rotateX(-Math.PI / 2).rotateY(Math.PI)
    const material = new THREE.MeshBasicMaterial({ map: hoofTexture(), transparent: true, depthWrite: false, opacity: 0.55, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 })
    this.mesh = new THREE.InstancedMesh(geometry, material, PRINTS)
    this.mesh.count = 0
    // Culled by a ball that grows with the ground trodden: its middle is the first print laid
    this.mesh.boundingSphere = new THREE.Sphere(new THREE.Vector3(), -1)
    this.mesh.raycast = () => null
  }

  stamp(print: Print) {
    const [dx, dz] = slopeAt(print.x, print.z, 0.2)
    TILT.setFromUnitVectors(UP, NORMAL.set(-dx, 1, -dz).normalize())
    POSE.position.set(print.x, groundAt(print.x, print.z) + 0.012, print.z)
    POSE.quaternion.setFromAxisAngle(UP, print.yaw).premultiply(TILT)
    POSE.updateMatrix()
    this.mesh.setMatrixAt(this.next % PRINTS, POSE.matrix)
    this.next += 1
    this.mesh.count = Math.min(PRINTS, this.next)
    this.mesh.instanceMatrix.needsUpdate = true
    const ball = this.mesh.boundingSphere as THREE.Sphere
    if (ball.radius < 0) ball.set(POSE.position, REACH)
    else ball.radius = Math.max(ball.radius, ball.center.distanceTo(POSE.position) + REACH)
  }

  dispose() {
    this.mesh.geometry.dispose()
    const material = this.mesh.material as THREE.MeshBasicMaterial
    material.map?.dispose()
    material.dispose()
  }
}

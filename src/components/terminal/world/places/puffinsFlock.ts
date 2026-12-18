import * as THREE from 'three'
import type { Puffin } from './puffinsColony'
import { wingMaterial } from './ptarmigansLook'
import { HEAD_YAW, MIDDLE, UPRIGHT, WING_COLOUR, puffinMaterials, wingGeometry } from './puffinsLook'

/** How deep the webs stand in the snow of the ledge */
export const TOES = 0.006
/** A bird with its wings out fits in this many metres round where it is */
const ROOM = 0.5
/**
 * Standing, it beats its wings across its upright body: the wings' own frame is tipped back this far (radians), nearly
 * as upright as the bird, so that whoever stands before it sees the flat of the wings and not their edge
 */
export const TIPPED = 1.2

const [BODY, WINGS, OFFSET] = [new THREE.Object3D(), new THREE.Object3D(), new THREE.Vector3()]
BODY.rotation.order = 'YXZ'
WINGS.rotation.order = 'YXZ'

/** Where one bird and its wings are: the body turns about its own middle, so that on the wing it lies level */
export function seat(b: Puffin): { body: THREE.Matrix4; wings: THREE.Matrix4 } {
  const y = b.y - TOES
  BODY.rotation.set((UPRIGHT - b.pitch) * b.level, b.yaw, b.bank + b.rock)
  OFFSET.copy(MIDDLE).applyEuler(BODY.rotation)
  BODY.position.set(b.x + MIDDLE.x - OFFSET.x, y + MIDDLE.y - OFFSET.y, b.z + MIDDLE.z - OFFSET.z)
  BODY.updateMatrix()
  WINGS.rotation.set(-b.pitch * b.level - TIPPED * (1 - b.level), b.yaw, b.bank)
  WINGS.position.set(b.x, y + MIDDLE.y, b.z)
  WINGS.updateMatrix()
  return { body: BODY.matrix, wings: WINGS.matrix }
}

type Part = { mesh: THREE.InstancedMesh; each: THREE.InstancedBufferAttribute }

/** One draw call for so many of a thing, each with three numbers of its own; culled by `ball`, never clicked */
function instanced(geometry: THREE.BufferGeometry, material: THREE.Material, count: number, own: string, ball: THREE.Sphere): Part {
  const each = new THREE.InstancedBufferAttribute(new Float32Array(count * 3), 3)
  each.setUsage(THREE.DynamicDrawUsage)
  geometry.setAttribute(own, each)
  const mesh = new THREE.InstancedMesh(geometry, material, count)
  mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage)
  mesh.boundingSphere = ball
  mesh.raycast = () => null
  return { mesh, each }
}

/** The whole colony as two draw calls, bodies and wings. `body` is the model's mesh as plain numbers, `map` its painting. */
export class PuffinFlock {
  readonly bodies: Part
  readonly wings: Part
  private readonly materials: THREE.Material[]
  /** The ball round the birds that are drawn, wherever they have got to: what both parts are culled by */
  private readonly ball = new THREE.Sphere()

  constructor(body: THREE.BufferGeometry, map: THREE.Texture | null, count: number) {
    const { plumage, shadow } = puffinMaterials(map)
    const feathers = wingMaterial()
    feathers.color.set(WING_COLOUR)
    this.bodies = instanced(body, plumage, count, 'aPose', this.ball)
    this.bodies.mesh.customDepthMaterial = shadow
    this.wings = instanced(wingGeometry(), feathers, count, 'aFly', this.ball)
    this.materials = [plumage, shadow, feathers]
  }

  /** Whether the birds throw the moon's shadow: only for a walker near enough to see it */
  shade(on: boolean) {
    this.bodies.mesh.castShadow = on
  }

  /** Puts every bird where the colony has it and hands its pose to the shaders; only the first `shown` are drawn */
  show(birds: readonly Puffin[], shown = birds.length) {
    const ball = this.ball
    ball.center.set(0, 0, 0)
    for (let i = 0; i < shown; i++) ball.center.set(ball.center.x + birds[i].x / shown, ball.center.y + birds[i].y / shown, ball.center.z + birds[i].z / shown)
    ball.radius = 0
    for (let i = 0; i < shown; i++) {
      const b = birds[i]
      ball.radius = Math.max(ball.radius, Math.hypot(b.x - ball.center.x, b.y - ball.center.y, b.z - ball.center.z) + ROOM)
      const at = seat(b)
      this.bodies.mesh.setMatrixAt(i, at.body)
      this.wings.mesh.setMatrixAt(i, at.wings)
      // The mount's head is turned; straight ahead is that much the other way
      this.bodies.each.setXYZ(i, b.nod, THREE.MathUtils.clamp(b.turn - HEAD_YAW, -1.5, 1.5), b.feet)
      this.wings.each.setXYZ(i, b.beat % (Math.PI * 2), b.spread, 0)
    }
    for (const part of [this.bodies, this.wings]) {
      part.mesh.count = shown
      part.mesh.instanceMatrix.needsUpdate = true
      part.each.needsUpdate = true
    }
  }

  dispose() {
    for (const thing of [this.bodies.mesh.geometry, this.wings.mesh.geometry, ...this.materials]) thing.dispose()
  }
}

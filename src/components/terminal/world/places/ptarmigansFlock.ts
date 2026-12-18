import * as THREE from 'three'
import type { Bird } from './ptarmigansCovey'
import { HEAD_YAW, HIP, MIDDLE, UPRIGHT, ptarmiganMaterials, wingGeometry, wingMaterial } from './ptarmigansLook'

/** How deep the toes stand in the snow, and how far the body comes down when the legs are folded right away */
export const TOES = 0.012
export const DROP = HIP.y - 0.008

const [BODY, WINGS, OFFSET] = [new THREE.Object3D(), new THREE.Object3D(), new THREE.Vector3()]
BODY.rotation.order = 'YXZ'
WINGS.rotation.order = 'YXZ'

/** Where one bird and its wings are: the body turns about its own middle, so that on the wing it lies level */
export function seat(b: Bird): { body: THREE.Matrix4; wings: THREE.Matrix4 } {
  const y = b.y - TOES - b.tuck * DROP * (1 - b.level)
  BODY.rotation.set((UPRIGHT - b.pitch) * b.level, b.yaw, b.bank)
  OFFSET.copy(MIDDLE).applyEuler(BODY.rotation)
  BODY.position.set(b.x + MIDDLE.x - OFFSET.x, y + MIDDLE.y - OFFSET.y, b.z + MIDDLE.z - OFFSET.z)
  BODY.updateMatrix()
  WINGS.rotation.set(-b.pitch * b.level, b.yaw, b.bank)
  WINGS.position.set(b.x, y + MIDDLE.y, b.z)
  WINGS.updateMatrix()
  return { body: BODY.matrix, wings: WINGS.matrix }
}

type Part = { mesh: THREE.InstancedMesh; each: THREE.InstancedBufferAttribute }

/** One draw call for so many of a thing, each with three numbers of its own; never culled, never clicked */
function instanced(geometry: THREE.BufferGeometry, material: THREE.Material, count: number, own: string): Part {
  const each = new THREE.InstancedBufferAttribute(new Float32Array(count * 3), 3)
  each.setUsage(THREE.DynamicDrawUsage)
  geometry.setAttribute(own, each)
  const mesh = new THREE.InstancedMesh(geometry, material, count)
  mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage)
  mesh.frustumCulled = false
  mesh.raycast = () => null
  return { mesh, each }
}

/** The whole covey as two draw calls, bodies and wings. `body` is the model's mesh as plain numbers, `map` its painting. */
export class Flock {
  readonly bodies: Part
  readonly wings: Part
  private readonly materials: THREE.Material[]

  constructor(body: THREE.BufferGeometry, map: THREE.Texture | null, count: number) {
    const { plumage, shadow } = ptarmiganMaterials(map)
    const feathers = wingMaterial()
    this.bodies = instanced(body, plumage, count, 'aPose')
    this.bodies.mesh.castShadow = true
    this.bodies.mesh.customDepthMaterial = shadow
    this.wings = instanced(wingGeometry(), feathers, count, 'aFly')
    this.materials = [plumage, shadow, feathers]
  }

  /** Puts every bird where the covey has it and hands its pose to the shaders */
  show(birds: readonly Bird[]) {
    birds.forEach((b, i) => {
      const at = seat(b)
      this.bodies.mesh.setMatrixAt(i, at.body)
      this.wings.mesh.setMatrixAt(i, at.wings)
      // The mount's head is turned; straight ahead is that much the other way
      this.bodies.each.setXYZ(i, b.peck, THREE.MathUtils.clamp(b.turn - HEAD_YAW, -1.3, 1.3), b.tuck)
      this.wings.each.setXYZ(i, b.beat % (Math.PI * 2), b.spread, b.glide)
    })
    for (const part of [this.bodies, this.wings]) {
      part.mesh.instanceMatrix.needsUpdate = true
      part.each.needsUpdate = true
    }
  }

  dispose() {
    for (const thing of [this.bodies.mesh.geometry, this.wings.mesh.geometry, ...this.materials]) thing.dispose()
  }
}

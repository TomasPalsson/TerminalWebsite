import * as THREE from 'three'
import type { Flock } from './farmWander'
import { FX, FZ, PEN, ground } from './farmLayout'
import { NECK, NOSE, fleeceGeometry, sheepGeometry } from './farmSheepShape'
import { COUNT, fleeceMaterial, sheepMaterial, sheepShadowMaterial, sheepUniforms } from './farmSheepShader'

type Vec3 = [number, number, number]
type Breed = { wool: Vec3; skin: Vec3; horns: boolean; scale: number }

/** White, grey, brown and black; two with horns, one still a lamb */
export const BREEDS: Breed[] = [
  { wool: [1.1, 1.06, 0.98], skin: [0.62, 0.55, 0.5], horns: true, scale: 1.04 },
  { wool: [1.0, 0.98, 0.92], skin: [0.7, 0.62, 0.55], horns: false, scale: 0.98 },
  { wool: [1.15, 1.12, 1.05], skin: [0.55, 0.5, 0.46], horns: false, scale: 0.74 },
  { wool: [0.55, 0.55, 0.58], skin: [0.3, 0.27, 0.25], horns: true, scale: 1.0 },
  { wool: [0.7, 0.68, 0.65], skin: [0.3, 0.26, 0.23], horns: false, scale: 0.96 },
  { wool: [0.5, 0.28, 0.14], skin: [0.2, 0.13, 0.09], horns: false, scale: 1.0 },
  { wool: [0.38, 0.22, 0.13], skin: [0.16, 0.1, 0.07], horns: false, scale: 0.94 },
  { wool: [0.2, 0.18, 0.17], skin: [0.1, 0.085, 0.075], horns: false, scale: 1.02 },
]

const [AT, QUAT, SCALE, MATRIX, UP, TIP] = [new THREE.Vector3(), new THREE.Quaternion(), new THREE.Vector3(), new THREE.Matrix4(), new THREE.Vector3(0, 1, 0), new THREE.Vector3()]
const X_AXIS = new THREE.Vector3(1, 0, 0)

/** Past this many metres from the nearest sheep, half the shells will do */
const FAR = 11

/** The fold and a little more: the flock never leaves it, so culling can use one fixed ball */
const FOLD_BALL = new THREE.Sphere(new THREE.Vector3(FX + (PEN.x0 + PEN.x1) / 2, ground((PEN.x0 + PEN.x1) / 2, 0) + 0.5, FZ), 9)

function instanced(geometry: THREE.BufferGeometry, material: THREE.Material, count: number): THREE.InstancedMesh {
  const mesh = new THREE.InstancedMesh(geometry, material, count)
  mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage)
  mesh.boundingSphere = FOLD_BALL.clone()
  return mesh
}

function attribute(geometry: THREE.BufferGeometry, name: string, size: number, count: number): THREE.InstancedBufferAttribute {
  const a = new THREE.InstancedBufferAttribute(new Float32Array(count * size), size)
  a.setUsage(THREE.DynamicDrawUsage)
  geometry.setAttribute(name, a)
  return a
}

/** All eight sheep as two instanced meshes: the bare animal, and its fleece in shells. Owns geometry, materials and the numbers they read. */
export class SheepRig {
  readonly core: THREE.InstancedMesh
  readonly fur: THREE.InstancedMesh
  private readonly uniforms
  private readonly pose: THREE.InstancedBufferAttribute
  private readonly mood: THREE.InstancedBufferAttribute
  private readonly furPose: THREE.InstancedBufferAttribute
  private readonly furMood: THREE.InstancedBufferAttribute

  constructor(private readonly shells: number) {
    this.uniforms = sheepUniforms(shells)
    const [coreGeo, furGeo] = [sheepGeometry(), fleeceGeometry()]
    this.pose = attribute(coreGeo, 'aPose', 4, COUNT)
    this.mood = attribute(coreGeo, 'aMood', 4, COUNT)
    this.furPose = attribute(furGeo, 'aPose', 4, COUNT * shells)
    this.furMood = attribute(furGeo, 'aMood', 4, COUNT * shells)
    const [wool, skin, furWool] = [attribute(coreGeo, 'aWool', 3, COUNT), attribute(coreGeo, 'aSkin', 3, COUNT), attribute(furGeo, 'aWool', 3, COUNT * shells)]
    BREEDS.forEach((b, i) => {
      wool.setXYZ(i, ...b.wool)
      skin.setXYZ(i, ...b.skin)
      this.mood.setZ(i, b.horns ? 1 : 0)
      this.mood.setW(i, i * 1.37 + 0.4)
      for (let k = 0; k < shells; k++) {
        furWool.setXYZ(k * COUNT + i, ...b.wool)
        this.furMood.setZ(k * COUNT + i, b.horns ? 1 : 0)
        this.furMood.setW(k * COUNT + i, i * 1.37 + 0.4)
      }
    })
    this.core = instanced(coreGeo, sheepMaterial(this.uniforms), COUNT)
    this.core.castShadow = true
    this.core.customDepthMaterial = sheepShadowMaterial(this.uniforms)
    this.core.receiveShadow = true
    this.fur = instanced(furGeo, fleeceMaterial(this.uniforms), COUNT * shells)
    this.fur.receiveShadow = true
  }

  /** Writes the flock's state for the shaders: where each stands, how its legs and head are, how hard it chews */
  update(flock: Flock, eye: THREE.Vector3) {
    let nearest = Infinity
    flock.sheep.forEach((s, i) => {
      const breed = BREEDS[i]
      AT.set(FX + s.x, ground(s.x, s.z), FZ + s.z)
      nearest = Math.min(nearest, AT.distanceTo(eye))
      MATRIX.compose(AT, QUAT.setFromAxisAngle(UP, s.yaw), SCALE.setScalar(breed.scale))
      this.core.setMatrixAt(i, MATRIX)
      this.pose.setXYZW(i, s.gait, s.walk, s.look, s.pitch)
      this.mood.setX(i, s.chew)
      this.mood.setY(i, s.shake)
      for (let k = 0; k < this.shells; k++) {
        this.fur.setMatrixAt(k * COUNT + i, MATRIX)
        this.furPose.setXYZW(k * COUNT + i, s.gait, s.walk, s.look, s.pitch)
        this.furMood.setX(k * COUNT + i, s.chew)
        this.furMood.setY(k * COUNT + i, s.shake)
      }
    })
    this.core.instanceMatrix.needsUpdate = true
    this.fur.instanceMatrix.needsUpdate = true
    this.pose.needsUpdate = true
    this.mood.needsUpdate = true
    this.furPose.needsUpdate = true
    this.furMood.needsUpdate = true
    const used = nearest > FAR ? Math.ceil(this.shells * 0.5) : this.shells
    this.fur.count = used * COUNT
    this.uniforms.uShells.value = used
  }

  /** Where a sheep's nostrils are in the world, and which way it is facing, for its breath */
  nose(flock: Flock, i: number, out: THREE.Vector3): THREE.Vector3 {
    const s = flock.sheep[i]
    TIP.set(NOSE[0] - NECK[0], NOSE[1] - NECK[1], NOSE[2] - NECK[2])
    TIP.applyAxisAngle(X_AXIS, s.pitch).applyAxisAngle(UP, s.look)
    TIP.add(AT.set(...NECK)).multiplyScalar(BREEDS[i].scale).applyAxisAngle(UP, s.yaw)
    return out.set(FX + s.x + TIP.x, ground(s.x, s.z) + TIP.y, FZ + s.z + TIP.z)
  }

  dispose() {
    ;[this.core, this.fur].forEach((m) => {
      m.geometry.dispose()
      ;(m.material as THREE.Material).dispose()
    })
    this.core.customDepthMaterial?.dispose()
  }
}

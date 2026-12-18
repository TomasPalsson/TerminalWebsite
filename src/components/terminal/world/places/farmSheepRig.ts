import * as THREE from 'three'
import { clone as cloneSkinned } from 'three/examples/jsm/utils/SkeletonUtils.js'
import { meshesOf } from '../creatures/models'
import { FX, FZ, ground } from './farmLayout'
import { SheepBones } from './farmSheepBones'
import { BREEDS, poseOf, restPose, type Breed, type Pose } from './farmSheepGait'
import { coat, hornMaterial, hornsGeometry, markBare } from './farmSheepLook'
import { GAIT_RATE, type Flock } from './farmWander'

/** The shapes the model can be pushed towards, in the order it lists them, and how hard each is pushed */
const MORPH = { breath: 0, blink: 1, earRight: 2, earLeft: 3, jaw: 4 }
const PUSH = { breath: 1, blink: 1, ear: 3, jaw: 4.5 }
/** Turning on the spot faster than this, in radians a second, is all steps */
const BRISK = 0.5

type Body = { holder: THREE.Group; bones: SheepBones; mesh: THREE.SkinnedMesh; size: number; yaw: number; shuffle: number; steps: number }

const angleDiff = (a: number, b: number) => Math.atan2(Math.sin(a - b), Math.cos(a - b))

/** All eight sheep: one download, one shape and one set of maps between them, a skeleton and a coat each */
export class SheepRig {
  readonly group = new THREE.Group()
  /** True once every sheep has been stood where the flock has it */
  posed = false
  private readonly bodies: Body[]
  private readonly pose: Pose = restPose()
  private readonly horns = { geometry: hornsGeometry(), material: hornMaterial() }

  constructor(model: THREE.Object3D) {
    this.bodies = BREEDS.map((breed) => this.body(model, breed))
  }

  private body(model: THREE.Object3D, breed: Breed): Body {
    const copy = cloneSkinned(model)
    const mesh = meshesOf(copy)[0] as THREE.SkinnedMesh
    const bones = new SheepBones(copy)
    bones.headSize = breed.head
    markBare(mesh)
    mesh.material = coat(mesh.material as THREE.MeshStandardMaterial, breed)
    mesh.castShadow = true
    mesh.receiveShadow = true
    // Culled by where it stood when it was made: room enough for a head at the ground or a leg stretched out
    mesh.computeBoundingSphere()
    mesh.boundingSphere.radius *= 1.4
    if (breed.horns) {
      const horns = new THREE.Mesh(this.horns.geometry, this.horns.material)
      horns.castShadow = true
      bones.wear(horns)
    }
    const holder = new THREE.Group()
    holder.scale.set(...breed.build).multiplyScalar(breed.scale)
    holder.add(copy)
    this.group.add(holder)
    return { holder, bones, mesh, size: breed.scale * breed.build[2], yaw: NaN, shuffle: 0, steps: 0 }
  }

  /** Stands every sheep where the flock has it and poses its bones */
  update(flock: Flock, t: number, dt: number) {
    this.posed = true
    flock.sheep.forEach((s, i) => {
      const b = this.bodies[i]
      b.holder.position.set(FX + s.x, ground(s.x, s.z), FZ + s.z)
      b.holder.rotation.y = s.yaw
      // A sheep that turns without going anywhere picks its feet up to do it
      const turning = Number.isNaN(b.yaw) || dt <= 0 ? 0 : Math.abs(angleDiff(s.yaw, b.yaw)) / dt
      b.yaw = s.yaw
      b.shuffle += (Math.min(1, turning / BRISK) * (1 - s.walk) - b.shuffle) * Math.min(1, dt * 6)
      b.steps += b.shuffle * GAIT_RATE * dt
      const pose = poseOf(s, t, i * 1.37 + 0.4, b.size, b.shuffle, b.steps, this.pose)
      b.bones.apply(pose)
      const push = b.mesh.morphTargetInfluences
      if (!push) return
      push[MORPH.breath] = pose.breath * PUSH.breath
      push[MORPH.blink] = pose.blink * PUSH.blink
      push[MORPH.earLeft] = pose.ears[0] * PUSH.ear
      push[MORPH.earRight] = pose.ears[1] * PUSH.ear
      push[MORPH.jaw] = pose.jaw * PUSH.jaw
    })
  }

  /** Where a sheep's nostrils are in the world, for its breath */
  nose(i: number, out: THREE.Vector3): THREE.Vector3 {
    return this.bodies[i].bones.nose(out)
  }

  dispose() {
    this.bodies.forEach((b) => (b.mesh.material as THREE.Material).dispose())
    this.horns.geometry.dispose()
    this.horns.material.dispose()
  }
}

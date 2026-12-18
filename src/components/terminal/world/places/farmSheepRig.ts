import * as THREE from 'three'
import { clone as cloneSkinned } from 'three/examples/jsm/utils/SkeletonUtils.js'
import { meshesOf } from '../creatures/models'
import { Watch, type View } from '../creatures/sight'
import { FX, FZ, ground } from './farmLayout'
import { SheepBones } from './farmSheepBones'
import { BREEDS, astride, cycleOf, newTread, poseOf, restPose, tread, type Breed, type Pose, type Tread } from './farmSheepGait'
import { coat, hornMaterial, hornsGeometry, markBare } from './farmSheepLook'
import { GAIT_RATE, SPEED, type Flock } from './farmWander'

/** The shapes the model can be pushed towards, in the order it lists them, and how hard each is pushed */
const MORPH = { breath: 0, blink: 1, earRight: 2, earLeft: 3, jaw: 4 }
const PUSH = { breath: 1, blink: 1, ear: 3, jaw: 4.5 }
/** Turning on the spot faster than this, in radians a second, is all steps */
const BRISK = 0.5

type Body = { holder: THREE.Group; watch: Watch; bones: SheepBones; mesh: THREE.SkinnedMesh; size: number; yaw: number; shuffle: number; steps: number; feet: Tread; rests: [number, number][]; settle: number; x: number; z: number }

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
    return { holder, watch: new Watch(holder), bones, mesh, size: breed.scale * breed.build[2], yaw: NaN, shuffle: 0, steps: 0, feet: newTread(), rests: bones.footRests(), settle: 0, x: NaN, z: NaN }
  }

  /**
   * Stands the first `shown` sheep where the flock has them and poses their bones: each with the seconds it is owed
   * when it is in `view`, from far off every few frames, and out of sight only moved
   */
  update(flock: Flock, t: number, delta: number, view: View, shown = flock.sheep.length) {
    this.posed = true
    flock.sheep.forEach((s, i) => {
      const b = this.bodies[i]
      b.holder.visible = i < shown
      if (!b.holder.visible) return
      const dt = Math.min(b.watch.take(view, delta), 0.2)
      if (dt <= 0 && b.watch.seen) return
      b.holder.position.set(FX + s.x, ground(s.x, s.z), FZ + s.z)
      b.holder.rotation.y = s.yaw
      // Moved unseen, it has not walked there: when it is next posed its feet are where they were under it
      if (dt <= 0) return void Object.assign(b, { yaw: NaN, x: NaN, z: NaN })
      const turned = Number.isNaN(b.yaw) ? 0 : angleDiff(s.yaw, b.yaw)
      // How far it has come since the last frame, along the way it faces, in the model's own metres
      const moved = Number.isNaN(b.x) ? 0 : ((s.x - b.x) * Math.sin(s.yaw) + (s.z - b.z) * Math.cos(s.yaw)) / b.size
      Object.assign(b, { yaw: s.yaw, x: s.x, z: s.z })
      // A sheep that turns without going anywhere picks its feet up to do it
      const [turning, going] = dt > 0 ? [Math.abs(turned) / dt, Math.min(1, (Math.abs(moved) * b.size) / (SPEED * dt))] : [0, 0]
      b.shuffle += (Math.min(1, turning / BRISK) * (1 - going) - b.shuffle) * Math.min(1, dt * 12)
      // One that has stopped with its feet still spread goes on stepping until they are under it
      b.settle += ((s.mode !== 'walk' && astride(b.feet) ? 1 : 0) - b.settle) * Math.min(1, dt * 8)
      b.steps += Math.max(b.shuffle, b.settle) * GAIT_RATE * dt
      const pose = poseOf(s, t, i * 1.37 + 0.4, b.size, Math.max(b.shuffle, b.settle), b.steps, this.pose)
      tread(b.feet, cycleOf(s.gait + b.steps, b.size), s.mode === 'walk' ? 1 : 0, moved, turned, b.rests, pose)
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

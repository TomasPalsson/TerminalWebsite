import * as THREE from 'three'
import { describe, expect, it } from 'vitest'
import { HorseRig, turnOnTop } from './horsesRig'

const CARRIAGE = { swish: 0, lift: 0, breath: 0, collect: 0 }

/** A neck of the model's bone names, each lying askew the way exported bones do, reaching forward from the withers */
function horse(heading = 0) {
  const root = new THREE.Group()
  root.rotation.y = heading
  let above: THREE.Object3D = root
  const lie = new THREE.Quaternion()
  for (const [i, name] of ['spine006_010', 'neck001_011', 'neck002_012', 'neck003_013', 'neck004_014', 'skull_015', 'skull_end_042'].entries()) {
    const bone = new THREE.Bone()
    bone.name = name
    // Undo the parent's lie, then lie some other way: the chain still runs straight along z
    const next = new THREE.Quaternion().setFromEuler(new THREE.Euler(0.4 * i, 1.1 * i, -0.7 * i))
    bone.quaternion.copy(lie).invert().multiply(next)
    bone.position.copy(new THREE.Vector3(0, i === 0 ? 1.1 : 0, i === 0 ? 0.3 : 0.15).applyQuaternion(lie.clone().invert()))
    lie.copy(next)
    above.add(bone)
    above = bone
  }
  root.updateMatrixWorld(true)
  return { root, rig: new HorseRig(root) }
}

describe('a horse\u2019s neck', () => {
  it('finds the nose ahead of the poll', () => {
    const { rig } = horse()
    rig.pose({ bend: 0, flex: 0, yaw: 0 }, CARRIAGE)
    expect(rig.nose.z - rig.poll.z).toBeCloseTo(0.15, 4)
    expect(rig.ahead.z).toBeCloseTo(1, 4)
  })

  it('lowers the nose when it bends and lifts it when it looks', () => {
    const [down, up] = [horse(), horse()]
    down.rig.pose({ bend: 1.3, flex: -0.4, yaw: 0 }, CARRIAGE)
    up.rig.pose({ bend: -0.25, flex: 0, yaw: 0 }, CARRIAGE)
    expect(down.rig.nose.y).toBeLessThan(0.6)
    expect(up.rig.nose.y).toBeGreaterThan(1.15)
    expect(Math.abs(down.rig.nose.x)).toBeLessThan(1e-4)
  })

  it('turns the head to its left for a positive turn, whichever way the horse stands', () => {
    const { rig } = horse()
    rig.pose({ bend: 0, flex: 0, yaw: 0.8 }, CARRIAGE)
    expect(rig.nose.x).toBeGreaterThan(0.2)
    const turned = horse(Math.PI / 2)
    turned.rig.pose({ bend: 0, flex: 0, yaw: 0.8 }, CARRIAGE)
    // Facing +x now, so its left is -z
    expect(turned.rig.nose.z).toBeLessThan(-0.2)
    expect(turned.rig.nose.y).toBeCloseTo(rig.nose.y, 4)
  })

  it('poses on top of the clip instead of piling up, whether or not the clip writes the bones again', () => {
    const { root, rig } = horse()
    const bones: THREE.Object3D[] = []
    root.traverse((o) => bones.push(o))
    const clip = bones.map((b) => b.quaternion.clone())
    const noses: number[] = []
    for (let frame = 0; frame < 6; frame++) {
      // A walk writes every frame, a stand writes once and then leaves the bones as it finds them
      if (frame < 3) bones.forEach((b, i) => b.quaternion.copy(clip[i]))
      rig.pose({ bend: 0.7, flex: 0, yaw: 0.2 }, CARRIAGE)
      noses.push(rig.nose.y)
    }
    for (const y of noses) expect(y).toBeCloseTo(noses[0], 5)
  })

  it('follows the clip when it moves a bone again', () => {
    const { root, rig } = horse()
    const neck = root.getObjectByName('neck001_011')!
    rig.pose({ bend: 0.3, flex: 0, yaw: 0 }, CARRIAGE)
    const before = rig.nose.y
    neck.quaternion.premultiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), 0.4))
    rig.pose({ bend: 0.3, flex: 0, yaw: 0 }, CARRIAGE)
    expect(rig.nose.y).not.toBeCloseTo(before, 2)
  })
})

describe('turning a bone on top of its clip', () => {
  it('turns about the horse\u2019s own axes however the bone and the horse lie', () => {
    const root = new THREE.Group()
    root.rotation.y = 1
    const parent = new THREE.Bone()
    parent.quaternion.setFromEuler(new THREE.Euler(0.3, 0.2, 1))
    const bone = new THREE.Bone()
    const tip = new THREE.Bone()
    tip.position.set(0, 0, 1)
    root.add(parent)
    parent.add(bone)
    bone.add(tip)
    root.updateMatrixWorld(true)
    const before = tip.getWorldPosition(new THREE.Vector3())
    const horse = root.getWorldQuaternion(new THREE.Quaternion())
    turnOnTop(bone, new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), 0.5), horse)
    const after = tip.getWorldPosition(new THREE.Vector3())
    // A turn about the upright: the tip keeps its height and swings by half a radian
    expect(after.y).toBeCloseTo(before.y, 5)
    expect(before.angleTo(after)).toBeGreaterThan(0.2)
    expect(before.clone().setY(0).angleTo(after.clone().setY(0))).toBeCloseTo(0.5, 4)
  })
})

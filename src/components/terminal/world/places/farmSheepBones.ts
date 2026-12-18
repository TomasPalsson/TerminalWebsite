import * as THREE from 'three'
import { bend, type Pose } from './farmSheepGait'

/** One bone, measured where the model stands at rest, and where the pose has taken it this frame */
type Joint = {
  bone: THREE.Bone
  parent: Joint | null
  restAt: THREE.Vector3
  restTurn: THREE.Quaternion
  restLocal: THREE.Vector3
  /** How far it is turned from rest, and where its root is, both in the space the skeleton stands in */
  turn: THREE.Quaternion
  at: THREE.Vector3
}

type Leg = { parts: Joint[]; foot: Joint; footTurn: THREE.Quaternion; lengths: number[]; aims: THREE.Vector3[] }

const [X, Y, Z] = [new THREE.Vector3(1, 0, 0), new THREE.Vector3(0, 1, 0), new THREE.Vector3(0, 0, 1)]
const [Q, Q2, V, V2, KNEE, STIFLE] = [new THREE.Quaternion(), new THREE.Quaternion(), new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()]
const BACK = new THREE.Vector3(0, 0.3, -1)
const M = new THREE.Matrix4()
/** Share of the head's turn and hang taken up by the withers, three neck bones and the head, each counted from the trunk */
const NECK_YAW = [0, 0.2, 0.45, 0.7, 1]
const NECK_HANG = [0.18, 1.15, 1.7, 1.95, 1.75]
/** Left hind, left fore, right hind, right fore, as the pose counts them */
const LEGS = [
  ['IKBackLegL', 'BackLegL', 'BackUpperLegL', 'BackLowerLegL'],
  ['IKFrontLegL', 'FrontUpperLegL', 'FrontLowerLegL'],
  ['IKBackLegR', 'BackLegR', 'BackUpperLegR', 'BackLowerLegR'],
  ['IKFrontLegR', 'FrontUpperLegR', 'FrontLowerLegR'],
]
/** The tip of the nose, in the skeleton's own measure */
const NOSE = new THREE.Vector3(0, 4.72, 4.66)
/** How far above the trunk bone's root the middle of the trunk is */
const MIDDLE = 2.6

/**
 * Moves one sheep's skeleton. The model has no walk of its own, and its hooves hang on bones of their own rather
 * than on the legs: so the hooves are put where the step wants them and each leg is bent to reach its hoof.
 */
export class SheepBones {
  private readonly joints = new Map<string, Joint>()
  private readonly legs: Leg[]
  private readonly neck: Joint[]
  private readonly noseLocal = new THREE.Vector3()
  /** Metres to one of the skeleton's own units */
  private readonly unit: number

  constructor(root: THREE.Object3D) {
    root.updateMatrixWorld(true)
    const bones: THREE.Bone[] = []
    root.traverse((o) => {
      if ((o as THREE.Bone).isBone) bones.push(o as THREE.Bone)
    })
    const stage = bones[0].parent as THREE.Object3D
    this.unit = stage.getWorldScale(V).y / root.getWorldScale(V2).y
    const toStage = stage.matrixWorld.clone().invert()
    for (const bone of bones) {
      const restAt = new THREE.Vector3()
      const restTurn = new THREE.Quaternion()
      M.multiplyMatrices(toStage, bone.matrixWorld).decompose(restAt, restTurn, V)
      const parent = [...this.joints.values()].find((j) => j.bone === bone.parent) ?? null
      const name = bone.name.replace(/_\d+$/, '').replace(/[^A-Za-z0-9]/g, '')
      this.joints.set(name, { bone, parent, restAt, restTurn, restLocal: bone.position.clone(), turn: new THREE.Quaternion(), at: restAt.clone() })
    }
    this.legs = LEGS.map(([foot, ...parts]) => this.leg(this.joint(foot), parts.map((p) => this.joint(p))))
    this.neck = ['Torso3', 'Neck1', 'Neck2', 'Neck3', 'Head'].map((n) => this.joint(n))
    const head = this.joint('Head')
    this.noseLocal.copy(NOSE).sub(head.restAt).applyQuaternion(Q.copy(head.restTurn).invert())
  }

  private joint(name: string): Joint {
    const found = this.joints.get(name)
    if (!found) throw new Error(`the sheep has no bone called ${name}`)
    return found
  }

  private leg(foot: Joint, parts: Joint[]): Leg {
    const ends = [...parts.slice(1).map((p) => p.restAt), foot.restAt]
    const aims = parts.map((p, i) => ends[i].clone().sub(p.restAt))
    return { parts, foot, footTurn: foot.bone.quaternion.clone(), lengths: aims.map((a) => a.length()), aims: aims.map((a) => a.normalize()) }
  }

  get head(): THREE.Bone {
    return this.joint('Head').bone
  }

  /** The head's size beside the body's: a lamb's is big */
  set headSize(size: number) {
    this.head.scale.setScalar(size)
  }

  /** Hangs on the head something that was made in the skeleton's own measure, such as horns */
  wear(thing: THREE.Object3D) {
    const head = this.joint('Head')
    thing.quaternion.copy(head.restTurn).invert()
    thing.position.copy(head.restAt).negate().applyQuaternion(thing.quaternion)
    head.bone.add(thing)
  }

  /** Where the bone's root has come to, given how its parent is turned */
  private carry(j: Joint): Joint {
    const p = j.parent as Joint
    j.at.subVectors(j.restAt, p.restAt).applyQuaternion(p.turn).add(p.at)
    return j
  }

  /** Writes a bone's own turn from how far it and its parent are turned from rest */
  private write(j: Joint) {
    const p = j.parent as Joint
    Q.copy(p.restTurn).invert()
    Q2.copy(p.turn).invert()
    j.bone.quaternion.copy(Q).multiply(Q2).multiply(j.turn).multiply(j.restTurn)
  }

  /** Turns a bone by `by` on top of its parent's turn; `by` is about the model's own axes */
  private hang(name: string, on: THREE.Quaternion, by?: THREE.Quaternion): Joint {
    const j = this.carry(this.joint(name))
    j.turn.copy(on)
    if (by) j.turn.multiply(by)
    this.write(j)
    return j
  }

  /** Points a leg bone from where it is towards `to` */
  private aim(j: Joint, rest: THREE.Vector3, to: THREE.Vector3) {
    j.turn.setFromUnitVectors(rest, V.subVectors(to, j.at).normalize())
    this.write(j)
  }

  /**
   * How much higher than it was made the trunk is carried: as high as the fore legs let it, so that a planted fore
   * leg is a straight pillar and the withers rise over it and sink between steps, as they do on a living sheep.
   */
  private carried(): number {
    let height = Infinity
    for (const leg of [this.legs[1], this.legs[3]]) {
      const shoulder = leg.parts[0].restAt
      const reach = (leg.lengths[0] + leg.lengths[1]) * 0.997
      const ahead = leg.foot.at.z - shoulder.z
      height = Math.min(height, leg.foot.at.y + Math.sqrt(Math.max(0, reach * reach - ahead * ahead)) - shoulder.y)
    }
    return height
  }

  private trunk(pose: Pose) {
    const u = 1 / this.unit
    const body = this.joint('Body')
    // It rolls about its middle, not about the bone's root down between the feet
    V.set(pose.sway * u + Math.sin(pose.roll) * MIDDLE, this.carried(), 0)
    body.at.copy(body.restAt).add(V)
    body.bone.position.copy(body.restLocal).add(V)
    body.turn.setFromAxisAngle(Z, pose.roll)
    Q.copy((body.parent as Joint).restTurn).invert()
    body.bone.quaternion.copy(Q).multiply(body.turn).multiply(body.restTurn)
    const back = this.hang('Back', body.turn)
    const tail = this.hang('Tail1', back.turn, Q.setFromAxisAngle(Y, pose.tail * 0.5))
    this.hang('Tail2', tail.turn, Q.setFromAxisAngle(Y, pose.tail))
    const torso = this.hang('Torso', back.turn, Q.setFromAxisAngle(Z, pose.twist * 0.5))
    const chest = this.hang('Torso2', torso.turn, Q.setFromAxisAngle(Z, pose.twist * 0.5))
    for (const side of ['L', 'R']) {
      this.hang(`BackShoulder${side}`, back.turn)
      this.hang(`FrontShoulder${side}`, chest.turn)
    }
    this.neck.forEach((j, i) => {
      Q.setFromAxisAngle(Y, pose.yaw * NECK_YAW[i]).multiply(Q2.setFromAxisAngle(X, pose.pitch * NECK_HANG[i]))
      if (i === 4) Q.multiply(Q2.setFromAxisAngle(Z, pose.headRoll))
      this.carry(j).turn.copy(chest.turn).multiply(Q)
      this.write(j)
    })
  }

  /** Plants a hoof and bends its leg to reach it */
  private stride(leg: Leg, z: number, y: number) {
    const u = 1 / this.unit
    const { foot, footTurn, parts, lengths, aims } = leg
    const [upper, lower] = [parts[parts.length - 2], parts[parts.length - 1]]
    const hind = parts.length === 3
    if (hind) this.aim(this.carry(parts[0]), aims[0], this.stifle(leg, z * u, y * u))
    const root = this.carry(upper)
    const reach = (lengths[lengths.length - 2] + lengths[lengths.length - 1]) * 0.998
    // A hoof too far off for the leg comes up to meet it, as a hind hoof does at the end of a step
    if (V.subVectors(foot.at, root.at).length() > reach) foot.at.copy(root.at).addScaledVector(V.normalize(), reach)
    foot.bone.position.copy(foot.restLocal).add(V.subVectors(foot.at, foot.restAt))
    foot.bone.quaternion.copy(footTurn).multiply(Q.setFromAxisAngle(X, y * u * 1.4))
    bend(root.at, foot.at, lengths[lengths.length - 2], lengths[lengths.length - 1], hind ? BACK : Z, KNEE)
    this.aim(upper, aims[aims.length - 2], KNEE)
    this.carry(lower)
    this.aim(lower, aims[aims.length - 1], foot.at)
  }

  /**
   * A hind leg has three bones. The thigh is given first: it swings with the hoof, so that the stifle, the joint
   * below it, leads the hock and the hoof as on a living sheep. This is where the stifle goes.
   */
  private stifle(leg: Leg, z: number, y: number): THREE.Vector3 {
    const hip = leg.parts[0]
    const swing = (-z * 0.32 - y * 0.9) / leg.lengths[0]
    return STIFLE.copy(leg.aims[0]).applyAxisAngle(X, swing).multiplyScalar(leg.lengths[0]).add(hip.at)
  }

  /** Puts the whole skeleton in a pose */
  apply(pose: Pose) {
    const u = 1 / this.unit
    this.legs.forEach((leg, k) => leg.foot.at.copy(leg.foot.restAt).add(V.set(pose.feet[k].x * u, pose.feet[k].y * u, pose.feet[k].z * u)))
    this.trunk(pose)
    this.legs.forEach((leg, k) => this.stride(leg, pose.feet[k].z, pose.feet[k].y))
  }

  /** Where the four feet rest under the body, [x, z] in metres on the model before it is sized, in the pose's order */
  footRests(): [number, number][] {
    return this.legs.map((leg) => [leg.foot.restAt.x * this.unit, leg.foot.restAt.z * this.unit])
  }

  /** Where the nostrils are in the world, as of the last picture drawn */
  nose(out: THREE.Vector3): THREE.Vector3 {
    return out.copy(this.noseLocal).applyMatrix4(this.head.matrixWorld)
  }
}

import * as THREE from 'three'

/** How the neck and head are held: bend of the whole neck (down is positive), flex of the head at the poll, turn */
export type NeckPose = { bend: number; flex: number; yaw: number }

/** What the body does besides: tail swish and lift in radians, breath -1..1, and 0..1 how collected it goes (the tolt) */
export type Carriage = { swish: number; lift: number; breath: number; collect: number }

/** Bones the neck is spread over, base to poll: the share of the bend and of the turn each takes */
const NECK: [RegExp, number, number][] = [
  [/^spine\.?006/, 0.3, 0],
  [/^neck\.?001/, 0.38, 0.2],
  [/^neck\.?002/, 0.16, 0.2],
  [/^neck\.?003/, 0.1, 0.2],
  [/^neck\.?004/, 0.06, 0.2],
]
const SKULL = /^skull(?!_end)/
const MUZZLE = /^skull_end/
const TAIL = /^tail\.?00[1-4]/
const CANNON = /^(forefoot|hind_foot)/
const CHEST = /^spine\.?00[34]/
/** The draft horse's feathered legs, drawn in to an Icelandic horse's shaggy ones: across the bone, not along it */
const SLIM = 0.74

const X = new THREE.Vector3(1, 0, 0)
const Y = new THREE.Vector3(0, 1, 0)
const [frame, back, above, turn, part] = [new THREE.Quaternion(), new THREE.Quaternion(), new THREE.Quaternion(), new THREE.Quaternion(), new THREE.Quaternion()]

function bonesLike(root: THREE.Object3D, like: RegExp): THREE.Object3D[] {
  const found: THREE.Object3D[] = []
  root.traverse((o) => {
    if ((o as THREE.Bone).isBone && like.test(o.name)) found.push(o)
  })
  return found
}

/**
 * Turns a bone on top of whatever its clip left it at. `by` is a turn in the horse's own space (x to its left, y up,
 * z to its nose) and `frame` is how the horse stands in the world, so a nod is a nod whichever way the bone lies.
 */
export function turnOnTop(bone: THREE.Object3D, by: THREE.Quaternion, horse: THREE.Quaternion) {
  bone.parent?.getWorldQuaternion(above)
  back.copy(horse).invert()
  // parent⁻¹ · horse · by · horse⁻¹ · parent: the turn, carried into the space the bone's own turn is written in
  turn.copy(above).invert().multiply(horse).multiply(by).multiply(back).multiply(above)
  bone.quaternion.premultiply(turn)
}

/** A bone moved by hand, with what its clip last left it at, what was last written over that, and where it sits on its parent */
type Driven = { bone: THREE.Object3D; clip: THREE.Quaternion; wrote: THREE.Quaternion; seat: THREE.Vector3; bend: number; yaw: number }

const driven = (bone: THREE.Object3D, bend = 0, yaw = 0): Driven => ({ bone, clip: bone.quaternion.clone(), wrote: bone.quaternion.clone(), seat: bone.position.clone(), bend, yaw })

/**
 * A draft horse's neck is too short to reach the ground its feet are on. Going down, the bend is taken further than
 * asked, the head opens out in line with the neck, and the neck itself gives a little, as much as `REACH` at full stretch.
 */
const DOWN = 1.5
const OPEN = 1.75
const REACH = 0.3
const smooth = THREE.MathUtils.smoothstep

/**
 * Back to what the clip said. A mixer only writes a bone when its clip moves it, and a standing horse's clip does
 * not: what is found there is then last frame's pose, and turning it again would wind the neck up like a spring.
 */
function rewind(d: Driven) {
  if (d.bone.quaternion.equals(d.wrote)) d.bone.quaternion.copy(d.clip)
  else d.clip.copy(d.bone.quaternion)
}

/** The bones of one horse that are moved by hand over its clips: neck and head, tail, chest; and where its muzzle is */
export class HorseRig {
  private readonly neck: Driven[]
  private readonly skull: Driven | undefined
  private readonly muzzle: THREE.Object3D | undefined
  private readonly tail: Driven[]
  private readonly chest: THREE.Object3D[]
  /** Tip of the nose, the poll between the ears, and the way the face points, in the world; fresh after `pose` */
  readonly nose = new THREE.Vector3()
  readonly poll = new THREE.Vector3()
  readonly ahead = new THREE.Vector3(0, 0, 1)

  constructor(private readonly root: THREE.Object3D) {
    this.neck = NECK.flatMap(([like, bend, yaw]) => bonesLike(root, like).map((bone) => driven(bone, bend, yaw)))
    this.skull = bonesLike(root, SKULL).map((bone) => driven(bone))[0]
    this.muzzle = bonesLike(root, MUZZLE)[0]
    this.tail = bonesLike(root, TAIL).map((bone) => driven(bone))
    this.chest = bonesLike(root, CHEST)
    for (const bone of bonesLike(root, CANNON)) bone.scale.set(SLIM, 1, SLIM)
  }

  private turn(d: Driven, yaw: number, pitch: number) {
    rewind(d)
    part.setFromAxisAngle(Y, yaw).multiply(turn.setFromAxisAngle(X, pitch))
    turnOnTop(d.bone, part, frame)
    d.wrote.copy(d.bone.quaternion)
  }

  /** Call after the mixer has written the clip into the bones */
  pose(neck: NeckPose, carriage: Carriage) {
    this.root.getWorldQuaternion(frame)
    const bend = (neck.bend > 0 ? neck.bend * DOWN : neck.bend) - 0.3 * carriage.collect
    const flex = (neck.flex < 0 ? neck.flex * OPEN : neck.flex) + 0.4 * carriage.collect
    const reach = 1 + REACH * smooth(neck.bend, 0.3, 1.2)
    this.neck.forEach((d, i) => {
      this.turn(d, neck.yaw * d.yaw, bend * d.bend)
      // The first two stay where they are seated: it is the neck that lengthens, not the chest
      if (i > 1) d.bone.position.copy(d.seat).multiplyScalar(reach)
    })
    if (this.skull) {
      this.turn(this.skull, neck.yaw * 0.2, flex)
      this.skull.bone.position.copy(this.skull.seat).multiplyScalar(reach)
    }
    this.tail.forEach((d, i) => this.turn(d, carriage.swish * (0.4 + 0.3 * i), i === 0 ? carriage.lift : carriage.lift * 0.15))
    for (const bone of this.chest) bone.scale.set(1 + 0.012 * carriage.breath, 1, 1 + 0.012 * carriage.breath)
    this.skull?.bone.getWorldPosition(this.poll)
    this.muzzle?.getWorldPosition(this.nose)
    if (this.skull && this.muzzle) this.ahead.subVectors(this.nose, this.poll).normalize()
  }
}

import * as THREE from 'three'
import { Actor } from '../creatures/actor'
import { snowLit } from '../creatures/models'
import { Watch } from '../creatures/sight'
import { arcRise, boneNamed, dutyFor, hangOf, legAt, legBeats, reachFor, shiftUp, swingTo, turnAbout, type Hang, type Legs } from '../creatures/quadruped'
import type { CatState } from './catMind'

type Model = { scene: THREE.Object3D; animations: THREE.AnimationClip[] }
type Bone = THREE.Object3D | undefined

/** The model's one clip: standing quietly, the tail swaying */
const STAND = 'Animation'

/** Joints of one leg from the body down, by the start of their names in the model, and the joint in its paw */
const LEG_BONES: Legs<string[]> = [
  ['Wolf_l_FrontLeg_HipSHJnt', 'Wolf_l_FrontLeg_KneeSHJnt', 'Wolf_l_FrontLeg_AnkleSHJnt', 'Wolf_l_FrontLeg_BallSHJnt'],
  ['Wolf_r_FrontLeg_HipSHJnt', 'Wolf_r_FrontLeg_KneeSHJnt', 'Wolf_r_FrontLeg_AnkleSHJnt', 'Wolf_r_FrontLeg_BallSHJnt'],
  ['Wolf_l_HindLeg_HipSHJnt', 'Wolf_l_HindLeg_Knee1SHJnt', 'Wolf_l_HindLeg_Knee2SHJnt', 'Wolf_l_HindLeg_BallSHJnt'],
  ['Wolf_r_HindLeg_HipSHJnt', 'Wolf_r_HindLeg_Knee1SHJnt', 'Wolf_r_HindLeg_Knee2SHJnt', 'Wolf_r_HindLeg_BallSHJnt'],
]
/** How far each joint folds at the top of a step, radians: fore legs fold back at the elbow, hind legs at the hock */
const FOLD: Legs<[number, number]> = [[0.7, 0.4], [0.7, 0.4], [0.35, -0.55], [0.35, -0.55]]
/** Metres covered in one round of the legs */
const STRIDE = 0.34
/** The furthest a leg swings either way, radians, and hip to paw in metres until the model's own legs have been measured */
const [WIDEST, LEG] = [0.48, 0.2]

/**
 * Sitting down, as turns about the axis across the body, radians (positive tips the nose down): the hips drop and
 * the back rises towards the shoulders, the fore legs stay upright, the hind legs fold under, the head stays level.
 */
export const SIT = { pelvis: -0.72, back: 0.05, thigh: -1.03, shin: 1.85, hock: -0.95, neck: 0.15, head: 0.3, tail: 0.82, wrap: 0.55 }
/** Gathered to leap, it is this much of the way to sat down */
const GATHERS = 0.55
/** The paw joints sit this far above the soles, and the hip joint this far above the fur under the rump, metres */
const [SOLE, RUMP] = [0.012, 0.085]

const smoothstep = (lo: number, hi: number, v: number) => {
  const t = Math.min(1, Math.max(0, (v - lo) / (hi - lo)))
  return t * t * (3 - 2 * t)
}

const UP = new THREE.Vector3(0, 1, 0)
const [RIGHT, AT] = [new THREE.Vector3(), new THREE.Vector3()]
const HANG: Hang = { drop: 0, ahead: 0 }

/** The cat as it is seen: one model standing in its clip, and everything else laid over that bone by bone */
export class CatBody {
  readonly actor: Actor
  readonly root: THREE.Object3D
  /** Its share of the walker's attention: asked before `pose`, see creatures/sight */
  readonly watch: Watch
  private readonly legs: Legs<Bone[]>
  private readonly pelvis: Bone
  private readonly spine: Bone[]
  private readonly neck: Bone[]
  private readonly tail: Bone[]
  private readonly coats: THREE.Material[] = []
  /** Every bone that is turned here, with how the clip last held it */
  private readonly rest: [THREE.Object3D, THREE.Quaternion][] = []
  /** Where the clip has the top joint of each leg: they are let down by hand so that a planted paw keeps the ground */
  private readonly seats: THREE.Vector3[]
  /** Top joint to paw of each leg, metres: how far a swing of the leg carries the paw */
  private readonly long: Legs<number>
  /** The shortest of them */
  private readonly short: number
  /** Where the legs are in their round, in turns */
  phase = 0

  constructor(model: Model) {
    this.actor = new Actor(model)
    this.root = this.actor.root
    this.root.rotation.order = 'YXZ'
    const lit = new Map<THREE.Material, THREE.Material>()
    this.root.traverse((o) => {
      const mesh = o as THREE.Mesh
      if (!mesh.isMesh) return
      mesh.castShadow = true
      const from = mesh.material as THREE.Material
      if (!lit.has(from)) lit.set(from, snowLit(from, 0.24))
      mesh.material = lit.get(from) as THREE.Material
    })
    this.coats.push(...lit.values())
    const find = (start: string) => boneNamed(this.root, start)
    this.legs = LEG_BONES.map((names) => names.map(find)) as Legs<Bone[]>
    this.root.updateMatrixWorld(true)
    this.long = this.legs.map(([top, , , paw]) => (top && paw ? top.getWorldPosition(new THREE.Vector3()).distanceTo(paw.getWorldPosition(new THREE.Vector3())) : LEG)) as Legs<number>
    this.short = Math.min(...this.long)
    this.pelvis = find('Wolf_ROOTSHJnt')
    this.spine = ['Wolf_Spine_01SHJnt', 'Wolf_Spine_02SHJnt', 'Wolf_Spine_03SHJnt', 'Wolf_Spine_04SHJnt'].map(find)
    this.neck = ['Wolf_Neck_01SHJnt', 'Wolf_Neck_02SHJnt', 'Wolf_Neck_TopSHJnt'].map(find)
    this.tail = ['Wolf_Tail_01_02SHJnt', 'Wolf_Tail_01_03SHJnt', 'Wolf_Tail_01_04SHJnt', 'Wolf_Tail_01_05SHJnt'].map(find)
    for (const bone of [this.pelvis, ...this.spine, ...this.neck, ...this.tail, ...this.legs.flat()]) if (bone) this.rest.push([bone, bone.quaternion.clone()])
    this.seats = this.legs.map(([top]) => top?.position.clone() ?? new THREE.Vector3())
    this.actor.play(STAND, { fade: 0 })
    this.watch = new Watch(this.root)
  }

  /** Out of sight it is only moved to where its mind has it, so that it is looked for in the right place */
  move(at: { x: number; z: number; heading: number; lift: number }, floor: (x: number, z: number) => number) {
    this.root.position.set(at.x, floor(at.x, at.z) + at.lift, at.z)
    this.root.rotation.y = at.heading
  }

  /** One frame: `floor` is the height of the ground at a point, `time` any running clock in seconds */
  pose(cat: CatState, dt: number, time: number, floor: (x: number, z: number) => number) {
    this.play(dt)
    const [sin, cos] = [Math.sin(cat.heading), Math.cos(cat.heading)]
    const going = smoothstep(0.03, 0.3, cat.speed)
    this.phase += (cat.speed * dt) / STRIDE
    const under = floor(cat.x, cat.z)
    const ground = under + cat.lift
    this.root.position.set(cat.x, ground, cat.z)
    this.root.rotation.set(-cat.pitch, cat.heading, 0)
    this.root.updateMatrixWorld(true)
    RIGHT.set(cos, 0, -sin)
    if (going > 0) this.stride(going, sin, cos)
    if (cat.air > 0) this.stretch(cat.air)
    // Gathered for a leap it is half sat down: haunches under it, fore legs straight
    const sat = Math.max(cat.sit, GATHERS * cat.crouch)
    if (sat > 0) this.settle(smoothstep(0, 1, sat))
    if (cat.arch > 0) this.pushUp(cat.arch, cat.sit, time)
    this.carry(cat, time)
    this.stand(cat, sat, under, sin, cos)
  }

  /**
   * Runs the clip and leaves every bone as the clip has it. The mixer only writes a joint when its value has changed
   * since the frame before, so a joint the clip holds still would keep last frame's turns and wind up: each is put
   * back first, and what the mixer then writes is remembered as the place to put it back to.
   */
  private play(dt: number) {
    for (const [bone, held] of this.rest) bone.quaternion.copy(held)
    this.legs.forEach(([top], i) => top?.position.copy(this.seats[i]))
    this.actor.update(dt)
    for (const [bone, held] of this.rest) if (!bone.quaternion.equals(held)) held.copy(bone.quaternion)
    this.legs.forEach(([top], i) => top && this.seats[i].copy(top.position))
  }

  /**
   * Swings the four legs, each on its own beat. The paws are down for as much of the step as the legs can cover the
   * ground in, and each leg swings as far as carries its paw back by the ground the cat covers meanwhile: the legs
   * go round by the distance walked, so a paw that is down stays where it was put.
   */
  private stride(going: number, sin: number, cos: number) {
    const beats = legBeats(0)
    const duty = dutyFor(STRIDE, this.short, WIDEST)
    this.legs.forEach(([upper, middle, lower, paw], leg) => {
      const { swing, lift } = legAt(this.phase + beats[leg], duty)
      const [fold, counter] = FOLD[leg]
      const turn = going * swingTo(swing, reachFor(STRIDE, duty, this.long[leg]))
      // A swung leg carries its paw round an arc: its top is let down by the rise of it, so the paw stays on the ground
      shiftUp(upper, -arcRise(hangOf(upper, paw, sin, cos, HANG), turn))
      turnAbout(upper, RIGHT, -turn - lift * going * 0.2)
      turnAbout(middle, RIGHT, lift * going * fold)
      turnAbout(lower, RIGHT, lift * going * counter)
    })
    turnAbout(this.spine[0], UP, going * 0.07 * Math.sin(this.phase * Math.PI * 2))
  }

  /** In the air: fore legs reaching ahead, hind legs trailing */
  private stretch(air: number) {
    this.legs.forEach(([upper, middle], leg) => {
      turnAbout(upper, RIGHT, (leg < 2 ? -0.7 : 0.6) * air)
      turnAbout(middle, RIGHT, (leg < 2 ? 0.3 : -0.2) * air)
    })
  }

  /** Sits down by `k`, 0..1 */
  private settle(k: number) {
    turnAbout(this.pelvis, RIGHT, SIT.pelvis * k)
    // The back rounds over from the hips to the shoulders
    for (const bone of this.spine) turnAbout(bone, RIGHT, SIT.back * k)
    // What is left of the tilt at the shoulders is taken back out of the fore legs, which stay upright
    const fore = -(SIT.pelvis + SIT.back * this.spine.length)
    this.legs.forEach(([upper, middle, lower], leg) => {
      if (leg < 2) return turnAbout(upper, RIGHT, fore * k)
      turnAbout(upper, RIGHT, SIT.thigh * k)
      turnAbout(middle, RIGHT, SIT.shin * k)
      turnAbout(lower, RIGHT, SIT.hock * k)
    })
    turnAbout(this.neck[1], RIGHT, SIT.neck * k)
    turnAbout(this.neck[2], RIGHT, SIT.head * k)
    // The tail lies on the ground and curls round to one side
    turnAbout(this.tail[0], RIGHT, SIT.tail * k)
    this.tail.forEach((bone, i) => i > 0 && turnAbout(bone, UP, SIT.wrap * k))
  }

  /** Under a hand: standing, the back goes up in a hump and the tail straight up; sat down, the head pushes up and rubs */
  private pushUp(arch: number, sit: number, time: number) {
    const hump = arch * (1 - sit) * 0.5
    turnAbout(this.spine[0], RIGHT, -hump)
    turnAbout(this.spine[2], RIGHT, 2 * hump)
    for (const [upper] of this.legs.slice(0, 2)) turnAbout(upper, RIGHT, -hump)
    turnAbout(this.tail[0], RIGHT, 1.3 * arch * (1 - sit))
    turnAbout(this.neck[0], RIGHT, -hump - 0.3 * arch * sit)
    turnAbout(this.neck[2], AT.set(Math.sin(this.root.rotation.y), 0, Math.cos(this.root.rotation.y)), 0.22 * arch * Math.sin(time * 2.4))
  }

  /** Head towards whoever it is watching, and the tip of the tail flicking */
  private carry(cat: CatState, time: number) {
    for (const bone of this.neck) {
      turnAbout(bone, UP, cat.look.yaw / this.neck.length)
      turnAbout(bone, RIGHT, -cat.look.pitch / this.neck.length)
    }
    const beat = Math.sin(time * 13) * 0.5 * cat.flick
    turnAbout(this.tail[2], UP, beat)
    turnAbout(this.tail[3], UP, beat * 1.4)
  }

  /** The lowest of the fore paws, and of the hind paws and (sat down) the rump: heights, and how far apart they are along the body */
  private lows(sit: number, sin: number, cos: number): { fore: number; hind: number; apart: number } {
    this.root.updateMatrixWorld(true)
    let [fore, hind, ahead, behind] = [Infinity, Infinity, 0, 0]
    this.legs.forEach((leg, i) => {
      const paw = leg[3]?.getWorldPosition(AT)
      if (!paw) return
      // How far along the body a pair of paws is, is the middle of the two: taking it from whichever happens to be
      // the lower would tip the cat to and fro as they change places by a hair
      const along = ((paw.x - this.root.position.x) * sin + (paw.z - this.root.position.z) * cos) / 2
      if (i < 2) [fore, ahead] = [Math.min(fore, paw.y - SOLE), ahead + along]
      else [hind, behind] = [Math.min(hind, paw.y - SOLE), behind + along]
    })
    // A cat on its feet has its rump high in the air: only one sat down rests on it
    const rump = this.pelvis ? this.pelvis.getWorldPosition(AT).y - RUMP + (1 - sit) * 0.2 : Infinity
    return { fore, hind: Math.min(hind, rump), apart: ahead - behind }
  }

  /**
   * Sets the whole cat down: tipped until fore and hind are level with each other, then lowered until they touch the
   * ground. In the air it keeps the tilt it was given and its lowest paws are as high as it is; coming down off a
   * perch that is its hind paws, and the fore paws reach below them, though never into the ground `under` it.
   */
  private stand(cat: CatState, sat: number, under: number, sin: number, cos: number) {
    const first = this.lows(sat, sin, cos)
    if (first.fore === Infinity || first.hind === Infinity) return
    if (cat.air === 0 && first.apart > 0.05) this.root.rotation.x += Math.atan2(first.fore - first.hind, first.apart)
    const { fore, hind } = this.lows(sat, sin, cos)
    const low = cat.onHind && cat.air > 0 ? Math.min(hind, fore + cat.lift) : Math.min(fore, hind)
    this.root.position.y += under + cat.lift - low
    this.root.updateMatrixWorld(true)
  }

  dispose() {
    for (const coat of this.coats) coat.dispose()
    this.actor.dispose()
  }
}

import * as THREE from 'three'
import { Actor } from '../creatures/actor'
import { snowLit } from '../creatures/models'
import { Watch } from '../creatures/sight'
import { arcRise, boneNamed, dutyFor, hangOf, legAt, legBeats, reachFor, shiftUp, swingTo, turnAbout, type Hang, type Legs } from '../creatures/quadruped'
import { PACE, type DogMind, type Trick } from './dogMind'

type Model = { scene: THREE.Object3D; animations: THREE.AnimationClip[] }

/** The model's clips, by what the dog is doing */
const CLIP = { stand: '0|standing_0', sit: '0|sitting_0' }
const TRICK_CLIP: Record<Trick, string> = { paw: '0|shake_0', rollover: '0|rollover_0', playDead: '0|play_dead_0' }

/** Joints of one leg from the body down, by the start of their names in the model */
const LEG_BONES: Legs<string[]> = [
  ['L_shoulder_jnt', 'L_elbow_jnt', 'L_wrist_jnt'],
  ['R_shoulder_jnt', 'R_elbow_jnt', 'R_wrist_jnt'],
  ['L_hip_jnt', 'L_knee_jnt', 'L_ankle_jnt'],
  ['R_hip_jnt', 'R_knee_jnt', 'R_ankle_jnt'],
]
/** How far each joint folds at the top of a step, radians: fore legs fold back at the elbow, hind legs at the hock */
const FOLD: Legs<[number, number]> = [[0.75, 0.45], [0.75, 0.45], [0.38, -0.6], [0.38, -0.6]]
/** The joint in each paw, in the same order */
const PAW_BONES: Legs<string> = ['LF_toes_jnt', 'RF_toes_jnt', 'LB_toes_jnt', 'RB_toes_jnt']
/** A trick's clip this many seconds behind the trick itself is brought up to it: the dog was not posed while nobody looked */
const BEHIND = 0.25
/** Laid out playing dead it reaches past the ball it is culled by, which was measured round it standing: this much wider */
const SPRAWL = 1.25
/** Shoulder or hip to the paw, metres, until the model's own legs have been measured */
const LEG = 0.3

/** The furthest a leg swings either way, radians: wider and the paws would leave the ground at the ends of a step */
const WIDEST = 0.48
/** Metres covered in one round of the legs, by pace */
const strideAt = (speed: number) => 0.34 + 0.2 * Math.min(speed, PACE.run)
const smoothstep = (lo: number, hi: number, v: number) => {
  const t = Math.min(1, Math.max(0, (v - lo) / (hi - lo)))
  return t * t * (3 - 2 * t)
}

const UP = new THREE.Vector3(0, 1, 0)
const RIGHT = new THREE.Vector3()
const HANG: Hang = { drop: 0, ahead: 0 }

/** The dog as it is seen: one model, the clip that fits its mood, and its legs, head and tail moved on top */
export class DogBody {
  readonly actor: Actor
  readonly root: THREE.Object3D
  /** Its share of the walker's attention: asked before `pose`, see creatures/sight */
  readonly watch: Watch
  private readonly legs: Legs<(THREE.Object3D | undefined)[]>
  private readonly neck: (THREE.Object3D | undefined)[]
  private readonly tail: (THREE.Object3D | undefined)[]
  private readonly spine: THREE.Object3D | undefined
  private coat: THREE.MeshStandardMaterial | undefined
  /** Every joint that is turned on top of its clip, and where the clip alone last left it */
  private readonly turned: THREE.Object3D[]
  private readonly posed: THREE.Quaternion[]
  /** Where the clip alone last left the top joint of each leg: they are let down by hand so the paws keep the ground */
  private readonly seats: THREE.Vector3[]
  /** Top joint to paw of each leg, metres: how far a swing of the leg carries the paw */
  private readonly long: Legs<number>
  private readonly paws: Legs<THREE.Object3D | undefined>
  /** The shortest and the longest of them */
  private readonly short: number
  private readonly tall: number
  /** Where the legs are in their round, in turns; only ever counted up here */
  phase = 0
  private doing = ''
  /** The clip of each trick, and the clock when the one it is doing began */
  private readonly tricks = new Map<string, THREE.AnimationAction>()
  private began = 0

  constructor(model: Model) {
    this.actor = new Actor(model)
    this.root = this.actor.root
    this.root.rotation.order = 'YXZ'
    this.root.traverse((o) => {
      const mesh = o as THREE.SkinnedMesh
      if (!mesh.isMesh) return
      if (mesh.boundingSphere) mesh.boundingSphere.radius *= SPRAWL
      mesh.castShadow = true
      mesh.material = this.coat ??= snowLit(mesh.material as THREE.Material, 0.22)
    })
    const find = (start: string) => boneNamed(this.root, start)
    this.legs = LEG_BONES.map((names) => names.map(find)) as Legs<(THREE.Object3D | undefined)[]>
    this.root.updateMatrixWorld(true)
    this.paws = PAW_BONES.map(find) as Legs<THREE.Object3D | undefined>
    this.long = this.legs.map(([top], leg) => {
      const paw = this.paws[leg]
      return top && paw ? top.getWorldPosition(new THREE.Vector3()).distanceTo(paw.getWorldPosition(new THREE.Vector3())) : LEG
    }) as Legs<number>
    this.short = Math.min(...this.long)
    this.tall = Math.max(...this.long)
    this.neck = ['neck_base_jnt', 'neck_mid_jnt', 'head_jnt'].map(find)
    this.tail = ['tail_1_jnt', 'tail_2_jnt', 'tail_3_jnt', 'tail_4_jnt'].map(find)
    this.spine = find('spine_1_jnt')
    this.turned = [...this.legs.flat(), ...this.neck, ...this.tail, this.spine].filter((b): b is THREE.Object3D => !!b)
    this.posed = this.turned.map((bone) => bone.quaternion.clone())
    this.seats = this.legs.map(([top]) => top?.position.clone() ?? new THREE.Vector3())
    for (const clip of model.animations) if (Object.values(TRICK_CLIP).includes(clip.name)) this.tricks.set(clip.name, this.actor.mixer.clipAction(clip))
    this.actor.play(CLIP.sit, { fade: 0 })
    this.watch = new Watch(this.root)
  }

  /** Out of sight it is only moved to where its mind has it, so that it is looked for in the right place */
  move(at: { x: number; z: number; heading: number }, floor: (x: number, z: number) => number) {
    this.root.position.set(at.x, floor(at.x, at.z), at.z)
    this.root.rotation.y = at.heading
  }

  /** The clip for what the mind is up to; a trick starts from its beginning every time */
  private act(mind: DogMind, time: number) {
    const want = mind.trick ? `trick:${mind.trick}` : mind.sitting ? 'sit' : 'stand'
    if (want === this.doing) return
    this.doing = want
    if (mind.trick) {
      this.actor.play(TRICK_CLIP[mind.trick], { fade: 0.4, once: true })
      this.began = time
    } else this.actor.play(mind.sitting ? CLIP.sit : CLIP.stand, { fade: 0.45 })
  }

  /**
   * A trick goes on while nobody looks, and the dog is not posed then: looked at again part of the way through, its
   * clip is put where the trick has got to, `dt` short of it, so it is never seen doing what it did seconds ago
   */
  private keepUp(mind: DogMind, time: number, dt: number) {
    const action = mind.trick && this.tricks.get(TRICK_CLIP[mind.trick])
    if (!action) return
    const at = Math.min(time - this.began, action.getClip().duration)
    if (Math.abs(action.time + dt - at) > BEHIND) action.time = Math.max(0, at - dt)
  }

  /** One frame: `floor` is the height of the ground at a point, `time` any running clock in seconds */
  pose(mind: DogMind, dt: number, time: number, floor: (x: number, z: number) => number) {
    // The mixer leaves a joint alone when its clip has not moved, so last frame's turns are taken off first: before a
    // clip is started, which remembers where it found the joints its tracks do not all cover
    this.turned.forEach((bone, i) => bone.quaternion.copy(this.posed[i]))
    this.legs.forEach(([top], i) => top?.position.copy(this.seats[i]))
    this.act(mind, time)
    this.keepUp(mind, time, dt)
    this.actor.update(dt)
    this.turned.forEach((bone, i) => this.posed[i].copy(bone.quaternion))
    this.legs.forEach(([top], i) => top && this.seats[i].copy(top.position))
    const [sin, cos] = [Math.sin(mind.heading), Math.cos(mind.heading)]
    const going = smoothstep(0.05, 0.5, mind.speed)
    this.phase += (mind.speed * dt) / strideAt(mind.speed)
    // Nose up on the way uphill, and a little bounce in the trot
    const slope = Math.atan2(floor(mind.x - sin * 0.22, mind.z - cos * 0.22) - floor(mind.x + sin * 0.22, mind.z + cos * 0.22), 0.44)
    // The paws are down for as much of the step as the legs can cover the ground in, and swing as far as that takes
    const stride = strideAt(mind.speed)
    const duty = dutyFor(stride, this.short, WIDEST)
    // A paw on a swinging leg goes round an arc, lowest under the body: the body rides half the arc lower, and each
    // leg's top joint is let down or up by the rest (see `stride`), so a planted paw is on the snow all the way
    const sink = going * this.tall * (1 - Math.cos(reachFor(stride, duty, this.tall))) * 0.5
    const bounce = going * 0.012 * Math.abs(Math.sin(this.phase * Math.PI * 2))
    this.root.position.set(mind.x, floor(mind.x, mind.z) + bounce - sink, mind.z)
    this.root.rotation.set(slope, mind.heading, 0)
    this.root.updateMatrixWorld(true)
    RIGHT.set(cos, 0, -sin)
    if (going > 0) this.stride(mind.speed, going, stride, duty, sink, sin, cos)
    this.carry(mind, time, going)
  }

  /** Swings the four legs for the pace it is going at */
  private stride(speed: number, going: number, stride: number, duty: number, sink: number, sin: number, cos: number) {
    const gallop = smoothstep(PACE.trot * 1.5, PACE.run, speed)
    const beats = legBeats(smoothstep(PACE.walk, PACE.trot, speed), gallop)
    this.legs.forEach(([upper, middle, lower], leg) => {
      const { swing, lift } = legAt(this.phase + beats[leg], duty)
      const [fold, counter] = FOLD[leg]
      const turn = going * swingTo(swing, reachFor(stride, duty, this.long[leg]))
      shiftUp(upper, sink - arcRise(hangOf(upper, this.paws[leg], sin, cos, HANG), turn))
      turnAbout(upper, RIGHT, -turn - lift * going * 0.22)
      turnAbout(middle, RIGHT, lift * going * fold)
      turnAbout(lower, RIGHT, lift * going * counter)
    })
    const round = this.phase * Math.PI * 2
    // The back swings from side to side with the hind legs, and at a gallop bends and stretches with every bound
    turnAbout(this.spine, UP, going * 0.06 * Math.sin(round))
    turnAbout(this.spine, RIGHT, gallop * 0.06 * Math.sin(round + 1.2))
  }

  /** Head towards whoever it is watching, tail going */
  private carry(mind: DogMind, time: number, going: number) {
    const lift = mind.look.pitch * (mind.sitting ? 0.35 : 1)
    for (const bone of this.neck) {
      turnAbout(bone, UP, mind.look.yaw / this.neck.length)
      turnAbout(bone, RIGHT, -lift / this.neck.length)
    }
    const beat = Math.sin(time * (9 + 5 * mind.wag)) * (0.1 + 0.3 * mind.wag) * (1 - 0.4 * going)
    this.tail.forEach((bone, i) => turnAbout(bone, UP, beat * (0.5 + i * 0.25)))
  }

  dispose() {
    this.coat?.dispose()
    this.actor.dispose()
  }
}

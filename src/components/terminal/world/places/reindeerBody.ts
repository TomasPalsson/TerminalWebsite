import * as THREE from 'three'
import { Actor, slices } from '../creatures/actor'
import { Watch } from '../creatures/sight'
import { boneNamed, legBeats, shiftUp, swingTo, turnAbout, type Legs } from '../creatures/quadruped'
import { groundAt } from '../terrain'
import { footing, type Footing } from './horsesStance'
import { dress, undress, type Dressed, type Look } from './reindeerCoat'
import { GRAZE, HIND_LEG, LEG, SPAN, dropOf, dutyOf, legAt, neckFor, reachOf, scrapeAt, strideOf, trotOf } from './reindeerGait'
import type { Deer } from './reindeerHerd'

type Model = { scene: THREE.Object3D; animations: THREE.AnimationClip[] }

/** The quiet end of the model's one long take: standing, shifting its weight, the tail going */
export const standing = (model: Model) => slices(model.animations[0], { stand: [20, 29] })

/** Joints of one leg from the body down, by the start of their names: left fore, right fore, left hind, right hind */
const LEG_BONES: Legs<string[]> = [
  ['F_L_hip', 'F_L_knee', 'F_L_ankle', 'F_L_toe'],
  ['F_R_hip', 'F_R_knee', 'F_R_ankle', 'F_R_toe'],
  ['B_L_hip', 'B_L_knee', 'B_L_ankle', 'B_L_toe'],
  ['B_R_hip', 'B_R_knee', 'B_R_ankle', 'B_R_toe'],
]
/** How far the two joints below the top fold in mid-step, radians: a fore leg at the knee, a hind leg at the hock, which bends the other way */
const FOLD: Legs<[number, number]> = [[0.85, 0.5], [0.85, 0.5], [-0.7, 0.75], [-0.7, 0.75]]
/** The neck from the shoulders to the skull, and the share of a bend each joint takes */
const NECK: [string, number][] = [['neck01', 0.34], ['neck02', 0.26], ['neck03', 0.22], ['neck04', 0.18]]
/** Tip of the muzzle as the model stands, metres from the point between its hooves */
const MUZZLE = new THREE.Vector3(0, 1.3, 0.9)
/** Grazing: one fore leg set forward and one back by this, radians, and the forehand let down by that */
const STANCE = 0.3
const DIP = 0.1
/** A scraping leg is let down at the shoulder by no more than this to keep its hoof on the snow, or up by that to clear it, and its hoof is carried forward this high, metres at the model's size */
const [GIVES, TAKES, CLEARS] = [0.1, 0.06, 0.07]
/** The hooves stand this deep in the snow */
const SUNK = 0.03

const smooth = THREE.MathUtils.smoothstep
const UP = new THREE.Vector3(0, 1, 0)
const ACROSS = new THREE.Vector3()
const AT = new THREE.Vector3()

/** Where a hoof came down: for the prints, and the click a reindeer's foot makes */
export type Tread = { x: number; z: number; yaw: number; fore: boolean }

/** One reindeer as it is seen: the model's copy standing, and legs, neck and tail moved on top of that */
export class ReindeerBody {
  readonly actor: Actor
  readonly root: THREE.Object3D
  /** Its share of the walker's attention: asked before `pose`, see creatures/sight */
  readonly watch: Watch
  /** Tip of the muzzle and the way the face points, in the world; fresh after `pose` */
  readonly nose = new THREE.Vector3()
  readonly ahead = new THREE.Vector3(0, 0, 1)
  /** Hooves that came down in the last `pose`: the first `trod` of these */
  readonly treads: Tread[] = LEG_BONES.map(() => ({ x: 0, z: 0, yaw: 0, fore: false }))
  trod = 0
  private readonly legs: Legs<(THREE.Object3D | undefined)[]>
  private readonly neck: (THREE.Object3D | undefined)[]
  private readonly seats: THREE.Vector3[]
  /** Where the two fore legs are seated in the chest: a scraping leg is let down from there */
  private readonly shoulders: THREE.Vector3[]
  private readonly tail: THREE.Object3D | undefined
  private readonly muzzle = new THREE.Vector3()
  private readonly dressed: Dressed
  /** Every joint that is turned on top of its clip, and where the clip alone last left it */
  private readonly turned: THREE.Object3D[]
  private readonly posed: THREE.Quaternion[]
  private readonly ground: Footing = { y: 0, pitch: 0, roll: 0 }
  private readonly steps: Legs<number> = [0, 0, 0, 0]
  /** How much lower the shoulders and the hips ride than over straight legs, as a share of the fore leg and the hind */
  private readonly ride = { fore: 0, hind: 0 }
  /** Where the legs are in their round, in turns */
  phase: number

  constructor(model: Model, clips: THREE.AnimationClip[], readonly look: Look, private readonly seed: number) {
    this.actor = new Actor(model, clips)
    this.root = this.actor.root
    this.root.rotation.order = 'YXZ'
    const find = (start: string) => boneNamed(this.root, start)
    this.legs = LEG_BONES.map((names) => names.map(find)) as Legs<(THREE.Object3D | undefined)[]>
    this.neck = NECK.map(([name]) => find(name))
    this.seats = this.neck.map((bone) => bone?.position.clone() ?? new THREE.Vector3())
    this.shoulders = [0, 1].map((leg) => this.legs[leg][0]?.position.clone() ?? new THREE.Vector3())
    this.tail = find('tail01')
    // The muzzle rides on the skull: found once as the model stands, kept as a point of the skull's own
    this.root.updateMatrixWorld(true)
    this.neck[3]?.worldToLocal(this.muzzle.copy(MUZZLE))
    this.dressed = dress(this.root, look, this.neck[3])
    this.root.scale.setScalar(look.size)
    this.watch = new Watch(this.root)
    this.turned = [...this.legs.flatMap((leg) => leg.slice(0, 3)), ...this.neck, this.tail].filter((b): b is THREE.Object3D => !!b)
    this.posed = this.turned.map((bone) => bone.quaternion.clone())
    this.phase = seed * 0.37
    this.actor.play('stand', { fade: 0, from: (seed * 0.23) % 1 })
  }

  /** One frame: stands the animal where its mind has it, in the gait that goes with its speed, head held as it means to */
  pose(deer: Deer, dt: number, time: number) {
    // The mixer leaves a joint alone when its clip has not moved, so last frame's turns are taken off first
    this.turned.forEach((bone, i) => bone.quaternion.copy(this.posed[i]))
    this.shoulders.forEach((seat, leg) => this.legs[leg][0]?.position.copy(seat))
    this.actor.update(dt)
    this.turned.forEach((bone, i) => this.posed[i].copy(bone.quaternion))
    this.shoulders.forEach((seat, leg) => seat.copy(this.legs[leg][0]?.position ?? seat))
    const size = this.look.size
    // Turning on the spot takes steps too
    const pace = Math.max(deer.speed, Math.abs(deer.turn) * 0.45)
    const going = smooth(pace, 0.05, 0.4)
    const trot = trotOf(deer.speed, size)
    // Fore and hind legs are not the same length: each swings as far as carries its own hoof over the ground covered
    const reach = Math.max(reachOf(deer.speed, size), 0.05) * going
    const hindReach = Math.max(reachOf(deer.speed, size, HIND_LEG), 0.05) * going
    const neck = neckFor(deer.head)
    const down = ((neck.stretch - 1) / GRAZE.stretch) * (1 - going)
    this.phase += (pace * dt) / strideOf(pace, size)
    const { y, pitch, roll } = footing(deer.x, deer.z, deer.heading, this.ground)
    // The shoulders ride over the fore legs and the hips over the hind: up over a planted leg, down between steps
    const [beats, duty, ease] = [legBeats(trot), dutyOf(deer.speed, size), Math.min(1, dt * 25)]
    this.ride.fore += (dropOf(this.phase + beats[0], this.phase + beats[1], duty, reach, this.ride.fore) - this.ride.fore) * ease
    this.ride.hind += (dropOf(this.phase + beats[2], this.phase + beats[3], duty, hindReach, this.ride.hind) - this.ride.hind) * ease
    const [fore, hind] = [this.ride.fore * LEG, this.ride.hind * HIND_LEG]
    const sink = ((fore + hind) / 2) * size + down * DIP * 0.6 * size
    const spring = trot * going * 0.025 * size * (0.5 - 0.5 * Math.cos(this.phase * Math.PI * 4))
    this.root.position.set(deer.x, y - SUNK - sink + spring, deer.z)
    this.root.rotation.set(THREE.MathUtils.clamp(pitch, -0.5, 0.5) + down * DIP + Math.atan2(fore - hind, SPAN), deer.heading, THREE.MathUtils.clamp(roll, -0.3, 0.3) - Math.atan((deer.speed * deer.turn) / 9.81) * 0.6)
    this.root.updateMatrixWorld(true)
    ACROSS.set(Math.cos(deer.heading), 0, -Math.sin(deer.heading))
    this.stride(deer, going, reach, hindReach, down, time)
    this.carry(deer, neck, going * (1 - trot), time)
    this.root.updateMatrixWorld(true)
    this.tread(deer, going)
    const skull = this.neck[3]
    if (!skull) return
    this.nose.copy(this.muzzle).applyMatrix4(skull.matrixWorld)
    this.ahead.setFromMatrixPosition(skull.matrixWorld).sub(this.nose).negate().normalize()
  }

  /** Out of sight it is only moved: where it stands and the way it faces, its muzzle with it, and no hoof comes down */
  move(deer: Deer) {
    AT.copy(this.root.position)
    this.root.position.set(deer.x, groundAt(deer.x, deer.z) - SUNK, deer.z)
    this.root.rotation.y = deer.heading
    this.nose.add(this.root.position).sub(AT)
    this.trod = 0
  }

  /** Swings the four legs for the pace; a grazing animal stands with one fore leg forward, and scrapes with it */
  private stride(deer: Deer, going: number, reach: number, hindReach: number, down: number, time: number) {
    const size = this.look.size
    const beats = legBeats(trotOf(deer.speed, size))
    const duty = dutyOf(deer.speed, size)
    const scraper = deer.hoof === 1 ? 0 : 1
    const paw = scrapeAt(time + this.seed)
    this.legs.forEach(([upper, middle, lower], leg) => {
      const { swing, lift } = legAt(this.phase + beats[leg], duty)
      const [fold, counter] = FOLD[leg]
      // `reach` already has `going` in it; the turn is the one that carries the hoof back at an even pace
      let top = -swingTo(swing, leg < 2 ? reach : hindReach) - going * lift * (leg < 2 ? 0.2 : 0.12)
      let [knee, pastern] = [going * lift * fold, going * lift * counter]
      if (leg < 2) {
        const scraping = leg === scraper ? deer.scrape * (1 - going) : 0
        top += down * STANCE * (leg === scraper ? -1 : 1) * (1 - scraping) + scraping * paw.swing
        knee += scraping * paw.fold
        pastern += scraping * paw.fold * 0.6
      }
      turnAbout(upper, ACROSS, top)
      turnAbout(middle, ACROSS, knee)
      turnAbout(lower, ACROSS, pastern)
    })
    this.setDown(scraper, 1 - scraper, deer.scrape * (1 - going), paw.lift)
  }

  /**
   * Moves a scraping leg at the shoulder, by `hold` of what it takes to have its hoof as deep in the snow as the one
   * beside it, or `lift` of the way up to where it is carried forward.
   */
  private setDown(leg: number, beside: number, hold: number, lift: number) {
    const [top, toe, other] = [this.legs[leg][0], this.legs[leg][3], this.legs[beside][3]]
    if (!top || !toe || !other || hold <= 0) return
    other.getWorldPosition(AT)
    const stands = AT.y - groundAt(AT.x, AT.z)
    toe.getWorldPosition(AT)
    const size = this.look.size
    const over = AT.y - groundAt(AT.x, AT.z) - stands - lift * CLEARS * size
    shiftUp(top, -hold * THREE.MathUtils.clamp(over, -TAKES * size, GIVES * size))
  }

  /** Neck and head as the animal means to hold them, a nod in the walk, and the tail */
  private carry(deer: Deer, neck: ReturnType<typeof neckFor>, walking: number, time: number) {
    const bend = neck.bend + walking * 0.05 * Math.sin(this.phase * Math.PI * 4)
    this.neck.forEach((bone, i) => {
      if (!bone) return
      turnAbout(bone, UP, deer.gaze / this.neck.length)
      turnAbout(bone, ACROSS, bend * NECK[i][1] - (i === 3 ? neck.open : 0))
      // The first stays where it is seated: it is the neck that lengthens, not the chest
      if (i > 0) bone.position.copy(this.seats[i]).multiplyScalar(neck.stretch)
    })
    const flick = Math.max(0, Math.sin(time * 0.7 + this.seed * 2.1) - 0.8) * 5
    turnAbout(this.tail, UP, 0.5 * flick * Math.sin(time * 14))
  }

  /** Notes which hooves have just come down, and where */
  private tread(deer: Deer, going: number) {
    this.trod = 0
    const beats = legBeats(trotOf(deer.speed, this.look.size))
    this.legs.forEach((leg, k) => {
      const step = Math.floor(this.phase + beats[k])
      const landed = step !== this.steps[k]
      this.steps[k] = step
      const toe = leg[3]
      if (!landed || !toe || going < 0.6) return
      const tread = this.treads[this.trod++]
      tread.x = toe.matrixWorld.elements[12]
      tread.z = toe.matrixWorld.elements[14]
      tread.yaw = deer.heading
      tread.fore = k < 2
    })
  }

  dispose() {
    undress(this.dressed)
    this.actor.dispose()
  }
}

import * as THREE from 'three'
import { seededRandom } from '../random'

/**
 * What stands in the snow, each made once and drawn many times: a tuft of frozen grass, stiff in the middle, its long
 * blades bent outwards and white with rime at the tips, and a clump of last summer's tall stalks with their seed heads still on.
 * Every corner carries `aBend`: how far it gives to the wind, nothing at the root and all of it at the tip.
 */

type V3 = [number, number, number]
type Dice = () => number

const ROOT: V3 = [0.085, 0.062, 0.03]
const STRAW: V3 = [0.44, 0.32, 0.13]
const DEAD: V3 = [0.3, 0.255, 0.18]
const RIME: V3 = [0.74, 0.8, 0.88]

const mix = (a: V3, b: V3, k: number): V3 => [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k]
const between = (dice: Dice, lo: number, hi: number) => lo + (hi - lo) * dice()

class Sheaf {
  private readonly position: number[] = []
  private readonly normal: number[] = []
  private readonly color: number[] = []
  private readonly bend: number[] = []
  private readonly index: number[] = []

  corner(at: V3, facing: V3, color: V3, bend: number): number {
    this.position.push(...at)
    this.normal.push(...facing)
    this.color.push(...color)
    this.bend.push(bend)
    return this.bend.length - 1
  }

  face(a: number, b: number, c: number) {
    this.index.push(a, b, c)
  }

  build(): THREE.BufferGeometry {
    const g = new THREE.BufferGeometry()
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.position, 3))
    g.setAttribute('normal', new THREE.Float32BufferAttribute(this.normal, 3))
    g.setAttribute('color', new THREE.Float32BufferAttribute(this.color, 3))
    g.setAttribute('aBend', new THREE.Float32BufferAttribute(this.bend, 1))
    g.setIndex(this.index)
    g.computeBoundingSphere()
    return g
  }
}

/** One leaf: where its root is, which way it falls, how far it leans at the root and how much further at the tip */
type Blade = { root: V3; heading: number; lean: number; curl: number; length: number; width: number; tint: V3; rime: number }

/**
 * A blade in three triangles: a broad foot, a narrower middle, a point. It is lit as the ground under it is (its
 * faces all look up and a little outwards), or a tuft would glint blade by blade as the walker goes round it.
 */
function blade(sheaf: Sheaf, { root, heading, lean, curl, length, width, tint, rime }: Blade) {
  const [dx, dz] = [Math.cos(heading), Math.sin(heading)]
  const facing: V3 = [dx * 0.45, 0.89, dz * 0.45]
  const along = (from: V3, tilt: number, far: number): V3 => [from[0] + dx * Math.sin(tilt) * far, from[1] + Math.cos(tilt) * far, from[2] + dz * Math.sin(tilt) * far]
  const middle = along(root, lean, length * 0.55)
  const tip = along(middle, lean + curl, length * 0.45)
  const side = (at: V3, half: number, sign: number): V3 => [at[0] - dz * half * sign, at[1], at[2] + dx * half * sign]
  const mid = mix(tint, RIME, rime * 0.45)
  const [a, b] = [sheaf.corner(side(root, width / 2, -1), facing, ROOT, 0), sheaf.corner(side(root, width / 2, 1), facing, ROOT, 0)]
  const [c, d] = [sheaf.corner(side(middle, width * 0.36, -1), facing, mid, 0.3), sheaf.corner(side(middle, width * 0.36, 1), facing, mid, 0.3)]
  const e = sheaf.corner(tip, facing, mix(tint, RIME, rime), 1)
  sheaf.face(a, b, d)
  sheaf.face(a, d, c)
  sheaf.face(c, d, e)
}

/** A short stiff blade is a single sliver */
function spike(sheaf: Sheaf, { root, heading, lean, length, width, tint, rime }: Omit<Blade, 'curl'>) {
  const [dx, dz] = [Math.cos(heading), Math.sin(heading)]
  const facing: V3 = [dx * 0.3, 0.95, dz * 0.3]
  const tip: V3 = [root[0] + dx * Math.sin(lean) * length, root[1] + Math.cos(lean) * length, root[2] + dz * Math.sin(lean) * length]
  const a = sheaf.corner([root[0] - dz * width * 0.5, root[1], root[2] + dx * width * 0.5], facing, ROOT, 0)
  const b = sheaf.corner([root[0] + dz * width * 0.5, root[1], root[2] - dx * width * 0.5], facing, ROOT, 0)
  sheaf.face(a, b, sheaf.corner(tip, facing, mix(tint, RIME, rime), 1))
}

/** A tuft has this many long blades that bend (three triangles each) and this many short stiff ones (one each) */
export const TUFT = { bent: 10, stiff: 18 }

/** A tuft about a foot high and as wide: short stiff blades in the middle, long ones falling outwards round them */
export function tuftGeometry(seed = 3): THREE.BufferGeometry {
  const dice = seededRandom(seed)
  const sheaf = new Sheaf()
  for (let k = 0; k < TUFT.stiff; k++) {
    const heading = k * 2.4 + dice() * 0.8
    const off = between(dice, 0, 0.07)
    spike(sheaf, { root: [Math.cos(heading) * off, 0, Math.sin(heading) * off], heading, lean: between(dice, 0.05, 0.6), length: between(dice, 0.14, 0.36), width: between(dice, 0.016, 0.026), tint: mix(STRAW, DEAD, dice() * 0.6), rime: between(dice, 0.1, 0.7) })
  }
  for (let k = 0; k < TUFT.bent; k++) {
    const heading = (k / TUFT.bent) * Math.PI * 2 + dice() * 0.5
    const off = between(dice, 0.03, 0.09)
    blade(sheaf, {
      root: [Math.cos(heading) * off, 0, Math.sin(heading) * off],
      heading,
      lean: between(dice, 0.4, 0.9),
      curl: between(dice, 0.4, 1.1),
      length: between(dice, 0.26, 0.44),
      width: between(dice, 0.018, 0.028),
      tint: mix(STRAW, DEAD, dice() * 0.6),
      rime: between(dice, 0.15, 0.75),
    })
  }
  return sheaf.build()
}

/** A stalk: a thin ribbon in two lengths, and at its top a seed head nodding the way the stalk leans */
function stalk(sheaf: Sheaf, root: V3, heading: number, lean: number, height: number, dice: Dice) {
  const tint = mix(STRAW, DEAD, dice() * 0.8)
  const half = 0.007
  const [dx, dz] = [Math.cos(heading), Math.sin(heading)]
  const at = (h: number, bow: number): V3 => [root[0] + dx * (Math.sin(lean) * h + bow), root[1] + Math.cos(lean) * h, root[2] + dz * (Math.sin(lean) * h + bow)]
  const facing: V3 = [dx * 0.3, 0.95, dz * 0.3]
  const rungs = [at(0, 0), at(height * 0.55, 0.015), at(height, 0.06)].map((p, i) => {
    const color = i === 0 ? ROOT : mix(tint, RIME, 0.15 * i)
    return [sheaf.corner([p[0] - dz * half, p[1], p[2] + dx * half], facing, color, (i / 2) ** 2), sheaf.corner([p[0] + dz * half, p[1], p[2] - dx * half], facing, color, (i / 2) ** 2)]
  })
  for (let i = 0; i < 2; i++) {
    sheaf.face(rungs[i][0], rungs[i][1], rungs[i + 1][1])
    sheaf.face(rungs[i][0], rungs[i + 1][1], rungs[i + 1][0])
  }
  // The head: a spindle heavy with seed and rime, hanging over
  const [long, wide] = [height * between(dice, 0.1, 0.16), between(dice, 0.009, 0.015)]
  const [foot, far] = [at(height * 0.97, 0.055), at(height * 0.97 + long * 0.55, 0.06 + long * 0.85)]
  const belly: V3 = [(foot[0] + far[0]) / 2, (foot[1] + far[1]) / 2, (foot[2] + far[2]) / 2]
  const head = mix(mix(STRAW, ROOT, 0.4), RIME, between(dice, 0.25, 0.7))
  const [a, b] = [sheaf.corner(foot, facing, head, 0.95), sheaf.corner(far, facing, mix(head, RIME, 0.5), 1)]
  const [c, d] = [sheaf.corner([belly[0] - dz * wide, belly[1] + wide, belly[2] + dx * wide], facing, head, 1), sheaf.corner([belly[0] + dz * wide, belly[1] - wide, belly[2] - dx * wide], facing, head, 1)]
  sheaf.face(a, c, b)
  sheaf.face(a, b, d)
}

export const STALKS = 8

/** Tall dry stalks, knee to hip high, out of a few blades at their foot */
export function stalksGeometry(seed = 11): THREE.BufferGeometry {
  const dice = seededRandom(seed)
  const sheaf = new Sheaf()
  for (let k = 0; k < STALKS; k++) {
    const heading = (k / STALKS) * Math.PI * 2 + dice() * 0.8
    const off = between(dice, 0.01, 0.07)
    stalk(sheaf, [Math.cos(heading) * off, 0, Math.sin(heading) * off], heading, between(dice, 0.04, 0.3), between(dice, 0.38, 0.85), dice)
  }
  for (let k = 0; k < 6; k++) {
    const heading = (k / 6) * Math.PI * 2 + dice()
    blade(sheaf, { root: [Math.cos(heading) * 0.04, 0, Math.sin(heading) * 0.04], heading, lean: between(dice, 0.5, 1), curl: between(dice, 0.3, 0.8), length: between(dice, 0.18, 0.3), width: 0.024, tint: mix(STRAW, DEAD, dice()), rime: between(dice, 0.2, 0.7) })
  }
  return sheaf.build()
}

/** Triangles of a shape */
export const trianglesOf = (g: THREE.BufferGeometry) => (g.index?.count ?? 0) / 3

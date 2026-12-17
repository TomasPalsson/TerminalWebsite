import { INK, rect } from './draw'
import { FIELD } from './game'

/** Width of one slice of cave, in units */
export const COL = 4
const CEILING = 17
const FLOOR = FIELD.h - 8
const START_GAP = 156
export const MIN_GAP = 74
/** Cave is dead straight for this many slices, so the first seconds are safe */
const STRAIGHT = 80
/** Slices one ledge spans: wide, so the passage never bends faster than the ship can follow */
const LEDGE = 34

export type Slice = { top: number; bot: number }
export type Crystal = { x: number; y: number; taken: boolean; missed?: boolean }

/** How wide the passage is `index` slices in: it narrows with distance, down to a floor */
export const gapAt = (index: number) => Math.max(MIN_GAP, START_GAP - index * COL * 0.0085)

/** Crystals in a row score more: x1, x1, x2 at 3 in a row, up to x4 */
export const chainMultiplier = (chain: number) => 1 + Math.min(3, Math.floor(chain / 3))

/** Does a ship at (sx, sy) touch a crystal? Boxy on purpose: forgiving */
export const touches = (sx: number, sy: number, c: Crystal) => !c.taken && Math.abs(c.x - sx) < 11 && Math.abs(c.y - sy) < 11

/** A cave made one slice at a time. Walls are smooth: the middle drifts with a capped slope, ledges are soft humps. */
export class Cave {
  slices: Slice[] = []
  crystals: Crystal[] = []
  /** Index of slices[0] */
  first = 0
  private made = 0
  private mid = FIELD.h / 2
  private slope = 0
  private ledgeLeft = 0
  private ledgeDepth = 0
  private ledgeTop = true
  private nextLedge = STRAIGHT + 20
  private nextCrystals = 36
  private crystalsLeft = 0
  private crystalWait = 0

  constructor(private random: () => number) {}

  /** Makes slices until `index` exists */
  ensure(index: number) {
    while (this.first + this.slices.length <= index) this.slices.push(this.make())
  }

  /** Forgets slices before `index` */
  trim(index: number) {
    while (this.first < index && this.slices.length > 1) {
      this.slices.shift()
      this.first += 1
    }
    while (this.crystals.length && (this.crystals[0].taken || this.crystals[0].x < (index - 4) * COL)) this.crystals.shift()
  }

  at(index: number): Slice {
    return this.slices[index - this.first] ?? this.slices[this.slices.length - 1]
  }

  /** Middle of the free passage at slice `index` */
  centre(index: number) {
    const s = this.at(index)
    return (s.top + s.bot) / 2
  }

  private drift(gap: number) {
    if (this.made < STRAIGHT) return
    const r = this.random()
    this.slope = (this.slope + (r - 0.5) * 0.28) * 0.985 + (FIELD.h / 2 - this.mid) * 0.0007
    this.slope = Math.max(-0.8, Math.min(0.8, this.slope))
    this.mid += this.slope
    const lo = CEILING + gap / 2
    const hi = FLOOR - gap / 2
    if (this.mid < lo || this.mid > hi) {
      this.mid = Math.max(lo, Math.min(hi, this.mid))
      this.slope = 0
    }
  }

  private hump(gap: number) {
    if (this.ledgeLeft === 0 && this.made >= this.nextLedge) {
      this.ledgeLeft = LEDGE
      this.ledgeDepth = gap * (0.12 + this.random() * 0.12)
      this.ledgeTop = this.random() < 0.5
      this.nextLedge = this.made + LEDGE + 22 + Math.floor(this.random() * 40)
    }
    if (this.ledgeLeft === 0) return 0
    this.ledgeLeft -= 1
    return this.ledgeDepth * Math.sin(Math.PI * (1 - (this.ledgeLeft + 1) / LEDGE))
  }

  private make(): Slice {
    const gap = gapAt(this.made)
    this.drift(gap)
    const bump = this.hump(gap)
    const slice = {
      top: this.mid - gap / 2 + (this.ledgeTop ? bump : 0),
      bot: this.mid + gap / 2 - (this.ledgeTop ? 0 : bump),
    }
    this.plant(slice)
    this.made += 1
    return slice
  }

  /** Crystals come in short trails along the middle of the free passage */
  private plant(slice: Slice) {
    if (this.crystalsLeft === 0 && this.made >= this.nextCrystals) {
      this.crystalsLeft = 3 + Math.floor(this.random() * 3)
      this.nextCrystals = this.made + 40 + Math.floor(this.random() * 40)
      this.crystalWait = 0
    }
    if (this.crystalsLeft === 0) return
    if (this.crystalWait > 0) {
      this.crystalWait -= 1
      return
    }
    const wobble = (this.random() - 0.5) * 0.25 * (slice.bot - slice.top)
    this.crystals.push({ x: this.made * COL, y: (slice.top + slice.bot) / 2 + wobble, taken: false })
    this.crystalsLeft -= 1
    this.crystalWait = 7
  }
}

/** A fixed pool of sparks: nothing is allocated while playing */
export class Sparks {
  private n = 120
  private x = new Float32Array(this.n)
  private y = new Float32Array(this.n)
  private vx = new Float32Array(this.n)
  private vy = new Float32Array(this.n)
  private life = new Float32Array(this.n)
  private size = new Float32Array(this.n)
  private color: string[] = Array.from({ length: this.n }, () => INK.orange)
  private next = 0

  emit(x: number, y: number, vx: number, vy: number, life: number, size: number, color: string) {
    const i = this.next
    this.next = (this.next + 1) % this.n
    this.x[i] = x
    this.y[i] = y
    this.vx[i] = vx
    this.vy[i] = vy
    this.life[i] = life
    this.size[i] = size
    this.color[i] = color
  }

  /** `random` is called once per spark, so bursts look rough but replay the same */
  burst(x: number, y: number, count: number, speed: number, color: string, random: () => number) {
    for (let k = 0; k < count; k++) {
      const a = random() * Math.PI * 2
      const s = speed * (0.3 + random() * 0.7)
      this.emit(x, y, Math.cos(a) * s, Math.sin(a) * s, 0.35 + random() * 0.4, 1.5 + random() * 2, color)
    }
  }

  step(dt: number) {
    for (let i = 0; i < this.n; i++) {
      if (this.life[i] <= 0) continue
      this.life[i] -= dt
      this.x[i] += this.vx[i] * dt
      this.y[i] += this.vy[i] * dt
      this.vy[i] += 60 * dt
    }
  }

  draw(ctx: CanvasRenderingContext2D) {
    for (let i = 0; i < this.n; i++) {
      if (this.life[i] <= 0) continue
      const s = this.size[i] * Math.min(1, this.life[i] * 3)
      rect(ctx, this.x[i] - s / 2, this.y[i] - s / 2, s, s, this.color[i])
    }
  }
}

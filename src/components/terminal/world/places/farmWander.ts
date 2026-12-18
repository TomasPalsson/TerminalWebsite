import { seededRandom } from '../../random'

export type Rect = { x0: number; x1: number; z0: number; z1: number }
export type Mode = 'stand' | 'chew' | 'look' | 'walk' | 'eat'
export type Pile = { x: number; z: number; left: number }

export type Sheep = {
  x: number
  z: number
  yaw: number
  mode: Mode
  timer: number
  goalX: number
  goalZ: number
  /** Head turn from straight ahead, and how far down it hangs */
  look: number
  lookGoal: number
  pitch: number
  pitchGoal: number
  /** Leg phase in radians, and how much of a walk it is (0 standing, 1 walking) */
  gait: number
  walk: number
  /** 0..1 how hard the jaw works */
  chew: number
  /** 1 right after a pat, fading */
  shake: number
  blocked: number
  pile: number
}

/** Half the room a sheep takes up: two never come closer than twice this */
export const BODY = 0.45
/** Metres a second */
export const SPEED = 0.55
/** Radians of leg phase a second while walking */
export const GAIT_RATE = 7.5
const TURN = 1.6
/** The head can swing this far before the body has to follow */
const NECK = 1.0
/** Visitors this close are looked at */
const CURIOUS = 7
const SHY = 2.2
/** Sheep-seconds of eating in one pile of hay */
const PILE_SECONDS = 130

const angleDiff = (a: number, b: number) => Math.atan2(Math.sin(a - b), Math.cos(a - b))
const ease = (dt: number, rate: number) => Math.min(1, dt * rate)

/** Eight sheep in a pen: they stand, chew, look about and wander, never leave it and never walk through each other */
export class Flock {
  readonly sheep: Sheep[] = []
  readonly piles: Pile[] = []
  private readonly random: () => number
  private readonly inner: Rect

  /** `keepOut`: things standing in the fold that a sheep goes round, such as a trough */
  constructor(readonly pen: Rect, count: number, seed: number, private readonly keepOut: Rect[] = []) {
    this.random = seededRandom(seed)
    this.inner = { x0: pen.x0 + BODY + 0.15, x1: pen.x1 - BODY - 0.15, z0: pen.z0 + BODY + 0.15, z1: pen.z1 - BODY - 0.15 }
    for (let i = 0; i < count; i++) this.sheep.push(this.arrive())
  }

  private spot(): [number, number] {
    const { x0, x1, z0, z1 } = this.inner
    for (let tries = 0; tries < 50; tries++) {
      const [x, z] = [x0 + this.random() * (x1 - x0), z0 + this.random() * (z1 - z0)]
      if (!this.blocked(x, z)) return [x, z]
    }
    return [(x0 + x1) / 2, (z0 + z1) / 2]
  }

  /** Inside something a sheep cannot stand in, or close enough that its body would be */
  private blocked(x: number, z: number): boolean {
    return this.keepOut.some((r) => x > r.x0 - BODY && x < r.x1 + BODY && z > r.z0 - BODY && z < r.z1 + BODY)
  }

  private free(x: number, z: number, but?: Sheep, gap = BODY * 2.1): boolean {
    return this.sheep.every((o) => o === but || Math.hypot(o.x - x, o.z - z) >= gap)
  }

  private arrive(): Sheep {
    let [x, z] = this.spot()
    for (let tries = 0; tries < 200 && !this.free(x, z); tries++) [x, z] = this.spot()
    const yaw = this.random() * Math.PI * 2
    return {
      x, z, yaw, mode: 'stand', timer: this.random() * 4, goalX: x, goalZ: z, look: 0, lookGoal: 0, pitch: 0, pitchGoal: 0,
      gait: this.random() * 6, walk: 0, chew: 0, shake: 0, blocked: 0, pile: -1,
    }
  }

  /** A visitor scatters hay: the flock comes to eat */
  scatterHay() {
    this.piles.length = 0
    const [cx, cz] = [(this.inner.x0 + this.inner.x1) / 2, (this.inner.z0 + this.inner.z1) / 2]
    for (let i = 0; i < 3; i++) {
      const [x, z] = this.spot()
      // Nearer the middle, away from the fence
      this.piles.push({ x: x * 0.7 + cx * 0.3, z: z * 0.7 + cz * 0.3, left: PILE_SECONDS })
    }
    this.sheep.forEach((s) => this.toHay(s))
  }

  /** A pat: the sheep looks round at whoever did it and shakes its fleece */
  pet(i: number) {
    const s = this.sheep[i]
    s.shake = 1
    s.timer = Math.max(s.timer, 2.5)
    if (s.mode === 'walk') s.mode = 'stand'
  }

  private toHay(s: Sheep) {
    if (!this.piles.length) return
    let best = 0
    this.piles.forEach((p, k) => {
      if (Math.hypot(p.x - s.x, p.z - s.z) < Math.hypot(this.piles[best].x - s.x, this.piles[best].z - s.z)) best = k
    })
    s.pile = best
    const p = this.piles[best]
    const around = Math.atan2(s.z - p.z, s.x - p.x) + (this.random() - 0.5) * 1.4
    s.goalX = Math.min(this.inner.x1, Math.max(this.inner.x0, p.x + Math.cos(around) * 0.85))
    s.goalZ = Math.min(this.inner.z1, Math.max(this.inner.z0, p.z + Math.sin(around) * 0.85))
    s.mode = 'walk'
    s.timer = 30
  }

  private choose(s: Sheep) {
    if (this.piles.length && s.mode !== 'eat') return this.toHay(s)
    const r = this.random()
    if (r < 0.34) Object.assign(s, { mode: 'stand', timer: 2 + this.random() * 5, pitchGoal: 0, lookGoal: 0 })
    else if (r < 0.62) Object.assign(s, { mode: 'chew', timer: 3 + this.random() * 6, pitchGoal: this.random() < 0.4 ? 0.55 : 0.08 })
    else if (r < 0.8) Object.assign(s, { mode: 'look', timer: 1.5 + this.random() * 2.5, pitchGoal: 0, lookGoal: (this.random() - 0.5) * 1.7 })
    else this.setOff(s)
  }

  private setOff(s: Sheep) {
    for (let tries = 0; tries < 30; tries++) {
      const [x, z] = this.spot()
      if (Math.hypot(x - s.x, z - s.z) < 1.5 || !this.free(x, z, s, BODY * 2.4)) continue
      Object.assign(s, { mode: 'walk', goalX: x, goalZ: z, timer: 25, blocked: 0, pitchGoal: 0, lookGoal: 0 })
      return
    }
    Object.assign(s, { mode: 'stand', timer: 2 })
  }

  update(dt: number, visitor: { x: number; z: number } | null) {
    const step = Math.min(dt, 0.1)
    for (const s of this.sheep) if (s.mode === 'eat' && this.piles[s.pile]) this.piles[s.pile].left -= step
    for (let k = this.piles.length - 1; k >= 0; k--) if (this.piles[k].left <= 0) this.finish(k)
    this.sheep.forEach((s) => {
      this.think(s, step, visitor)
      this.move(s, step)
    })
    this.separate()
  }

  private finish(k: number) {
    this.piles.splice(k, 1)
    this.sheep.forEach((s) => {
      if (s.pile === k) Object.assign(s, { pile: -1, mode: 'stand', timer: 1 + this.random() * 2, pitchGoal: 0 })
      else if (s.pile > k) s.pile -= 1
    })
  }

  private think(s: Sheep, dt: number, visitor: { x: number; z: number } | null) {
    s.timer -= dt
    if (s.timer <= 0) this.choose(s)
    s.shake = Math.max(0, s.shake - dt * 0.9)
    if (s.mode === 'eat') s.pitchGoal = 0.85
    const near = visitor && s.mode !== 'walk' ? Math.hypot(visitor.x - s.x, visitor.z - s.z) : Infinity
    if (visitor && near < CURIOUS) {
      const turn = angleDiff(Math.atan2(visitor.x - s.x, visitor.z - s.z), s.yaw)
      s.lookGoal = Math.max(-NECK, Math.min(NECK, turn))
      if (Math.abs(turn) > NECK) s.yaw += Math.sign(turn) * Math.min(Math.abs(turn) - NECK, 0.7 * dt)
      if (near < SHY || s.mode !== 'eat') s.pitchGoal = near < SHY ? 0 : s.pitchGoal
    }
    s.look += (s.lookGoal - s.look) * ease(dt, 3)
    s.pitch += (s.pitchGoal - s.pitch) * ease(dt, 2.5)
    const chewing = s.mode === 'chew' || s.mode === 'eat'
    s.chew += ((chewing ? 1 : 0) - s.chew) * ease(dt, 3)
  }

  /** Walks towards the goal unless that would push into another sheep or out of the fold */
  private move(s: Sheep, dt: number) {
    const walking = s.mode === 'walk'
    s.walk += ((walking ? 1 : 0) - s.walk) * ease(dt, 4)
    if (!walking) return
    const [dx, dz] = [s.goalX - s.x, s.goalZ - s.z]
    const dist = Math.hypot(dx, dz)
    if (dist < 0.12) return this.arrived(s)
    const off = angleDiff(Math.atan2(dx, dz), s.yaw)
    s.yaw += Math.sign(off) * Math.min(Math.abs(off), TURN * dt)
    s.lookGoal = 0
    if (Math.abs(off) > 0.6) return
    const reach = Math.min(dist, SPEED * dt * (1 - Math.abs(off)))
    const [nx, nz] = [s.x + (dx / dist) * reach, s.z + (dz / dist) * reach]
    if (!this.blocked(nx, nz) && this.clear(s, nx, nz)) {
      s.x = nx
      s.z = nz
      // The legs go round by the ground covered, not by the clock: slower while it is still turning to its way
      s.gait += (reach / SPEED) * GAIT_RATE
      s.blocked = 0
      return
    }
    s.blocked += dt
    if (s.blocked > 0.7) this.giveUp(s)
  }

  /** Not into another sheep, unless it is leaving it */
  private clear(s: Sheep, x: number, z: number): boolean {
    return this.sheep.every((o) => {
      if (o === s) return true
      const [before, after] = [Math.hypot(o.x - s.x, o.z - s.z), Math.hypot(o.x - x, o.z - z)]
      return after >= BODY * 2 || after > before
    })
  }

  private arrived(s: Sheep) {
    if (s.pile >= 0 && this.piles[s.pile]) Object.assign(s, { mode: 'eat', timer: 40, pitchGoal: 0.85 })
    else Object.assign(s, { mode: 'stand', timer: 1.5 + this.random() * 3 })
  }

  private giveUp(s: Sheep) {
    const p = this.piles[s.pile]
    const closeToHay = p && Math.hypot(p.x - s.x, p.z - s.z) < 1.7
    if (closeToHay) return this.arrived(s)
    s.blocked = 0
    if (p) this.toHay(s)
    else Object.assign(s, { mode: 'stand', timer: 1 + this.random() * 2 })
  }

  /** Pushes apart any that touch, and keeps all inside the fold */
  private separate() {
    const { x0, x1, z0, z1 } = this.inner
    for (let pass = 0; pass < 2; pass++) {
      this.sheep.forEach((s) => this.pushOutOfKeepOuts(s))
      this.sheep.forEach((a, i) => {
        for (let j = i + 1; j < this.sheep.length; j++) {
          const b = this.sheep[j]
          const [dx, dz] = [b.x - a.x, b.z - a.z]
          const d = Math.hypot(dx, dz)
          if (d >= BODY * 2) continue
          const [ux, uz] = d < 1e-4 ? [1, 0] : [dx / d, dz / d]
          const push = (BODY * 2 - d) / 2
          a.x -= ux * push
          a.z -= uz * push
          b.x += ux * push
          b.z += uz * push
        }
        a.x = Math.min(x1, Math.max(x0, a.x))
        a.z = Math.min(z1, Math.max(z0, a.z))
      })
    }
  }

  /** Out through the nearest side of anything it has been pressed into */
  private pushOutOfKeepOuts(s: Sheep) {
    for (const r of this.keepOut) {
      const [l, rt, t, b] = [r.x0 - BODY, r.x1 + BODY, r.z0 - BODY, r.z1 + BODY]
      if (s.x <= l || s.x >= rt || s.z <= t || s.z >= b) continue
      const out = [s.x - l, rt - s.x, s.z - t, b - s.z]
      // Never out through the fence
      if (l < this.inner.x0) out[0] = Infinity
      if (rt > this.inner.x1) out[1] = Infinity
      if (t < this.inner.z0) out[2] = Infinity
      if (b > this.inner.z1) out[3] = Infinity
      const side = out.indexOf(Math.min(...out))
      if (side === 0) s.x = l
      else if (side === 1) s.x = rt
      else if (side === 2) s.z = t
      else s.z = b
    }
  }
}

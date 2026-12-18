import type { Corner, LadPlan, Pt } from './yuleLads'

/**
 * A Yule lad is shy. Left alone he is busy with his mischief; stared at from near enough he stops dead, as if that
 * made him a fence post; when somebody comes within a few metres he scurries behind the nearest cover, squats
 * there, and after a while puts his head out to see whether they are gone. Whoever walks round the cover finds he
 * has gone round it too. When the coast is clear he goes back to what he was doing.
 */
export type LadState = 'busy' | 'frozen' | 'fleeing' | 'hidden' | 'peeking' | 'returning'

/** Metres: he runs when somebody is nearer than FLEE, and comes back when they are further than SAFE */
export const [FLEE, SAFE] = [6, 11]
/** He feels a stare from this far off, when it is this near to straight at him (cosine), after this many seconds */
export const [STARE_FROM, STARE, STARED] = [22, Math.cos(0.14), 0.45]
/** A glance that has moved this far off him (cosine) for this long lets him go on */
const [AWAY, FORGOTTEN] = [Math.cos(0.3), 1.3]
/** Metres a second: scurrying off, shuffling round his cover, strolling back */
export const [RUN, SIDLE, STROLL] = [3.4, 2.6, 1.0]
/** Seconds squatting before he looks, the longest he looks, and how long it must stay quiet before he comes out */
const [PATIENCE, LOOK, QUIET] = [2.6, 4.5, 2.5]
/** Metres one round of his short legs covers */
const STRIDE = 0.55

export type Walker = { x: number; z: number; /** Cosine of the angle between where they look and where he is */ watching: number }

const wrap = (angle: number) => Math.atan2(Math.sin(angle), Math.cos(angle))
const turnTo = (from: number, to: number, most: number) => from + Math.max(-most, Math.min(most, wrap(to - from)))

/** Where he squats: straight behind a round cover as the walker sees it, or at whichever corner is furthest from them */
export function hideAt(plan: LadPlan, walker: Pt, out: Pt): Pt {
  const cover = plan.cover
  if (cover.kind === 'round') {
    const [dx, dz] = [cover.x - walker.x, cover.z - walker.z]
    const d = Math.hypot(dx, dz) || 1
    out.x = cover.x + (dx / d) * (cover.r + 0.3)
    out.z = cover.z + (dz / d) * (cover.r + 0.3)
    return out
  }
  let best = -1
  for (const spot of cover.spots) {
    const far = Math.hypot(spot.x - walker.x, spot.z - walker.z)
    if (far > best) [best, out.x, out.z] = [far, spot.x, spot.z]
  }
  return out
}

const GOAL: Pt = { x: 0, z: 0 }

export class LadMind {
  x: number
  z: number
  heading: number
  state: LadState = 'busy'
  /** Seconds of mischief done: it stops while he is frozen or away, so he picks up where he left off */
  work = 0
  speed = 0
  /** Where his legs are in their round, in turns */
  stride = 0
  /** 0 standing, 1 squatting */
  crouch = 0
  peek = 0
  /** How far his head is turned towards the walker, radians */
  gaze = 0
  private since = 0
  private stared = 0
  private corner: Corner | null = null
  /** Whether he has rounded the point on the way to his corner */
  private rounded = false

  constructor(readonly plan: LadPlan) {
    this.x = plan.spot.x
    this.z = plan.spot.z
    this.heading = plan.facing
  }

  update(dt: number, walker: Walker) {
    const far = Math.hypot(walker.x - this.x, walker.z - this.z)
    this.since += dt
    this.speed = 0
    this[this.state](dt, walker, far)
    const down = this.state === 'hidden' ? 1 : this.state === 'peeking' ? 0.2 : 0
    this.crouch += (down - this.crouch) * Math.min(1, dt * 7)
    this.peek += ((this.state === 'peeking' ? 1 : 0) - this.peek) * Math.min(1, dt * 5)
    this.stride += (this.speed * dt) / STRIDE
    // Peeking he turns his head to whoever is there, as far as a neck goes
    const towards = this.state === 'peeking' ? wrap(Math.atan2(walker.x - this.x, walker.z - this.z) - this.heading) : 0
    this.gaze += (Math.max(-1.2, Math.min(1.2, towards)) - this.gaze) * Math.min(1, dt * 6)
  }

  private go(state: LadState) {
    this.state = state
    this.since = 0
    this.stared = 0
    if (state === 'fleeing') this.corner = null
    if (state === 'fleeing' || state === 'returning') this.rounded = false
  }

  /** Goes towards a point at a speed; answers whether he is there */
  private walk(to: Pt, speed: number, dt: number): boolean {
    const [dx, dz] = [to.x - this.x, to.z - this.z]
    const d = Math.hypot(dx, dz)
    if (d < 0.08) return true
    const step = Math.min(d, speed * dt)
    this.x += (dx / d) * step
    this.z += (dz / d) * step
    this.speed = step / Math.max(dt, 1e-4)
    this.heading = turnTo(this.heading, Math.atan2(dx, dz), dt * 14)
    return false
  }

  /** At his mischief, pacing if that is part of it */
  private busy(dt: number, walker: Walker, far: number) {
    if (far < FLEE) return this.go('fleeing')
    this.work += dt
    const beat = this.plan.beat
    if (beat) {
      const round = (this.work / beat.seconds) % 1
      const along = 1 - Math.abs(1 - 2 * round) * 2
      this.x = this.plan.spot.x + beat.dx * along
      this.z = this.plan.spot.z + beat.dz * along
      this.heading = turnTo(this.heading, Math.atan2(beat.dx, beat.dz) + (round < 0.5 ? 0 : Math.PI), dt * 5)
    } else this.heading = turnTo(this.heading, this.plan.facing, dt * 6)
    this.stared = far < STARE_FROM && walker.watching > STARE ? this.stared + dt : Math.max(0, this.stared - dt)
    if (this.stared > STARED) this.go('frozen')
  }

  private frozen(dt: number, walker: Walker, far: number) {
    if (far < FLEE) return this.go('fleeing')
    this.stared = walker.watching < AWAY || far > STARE_FROM ? this.stared + dt : 0
    if (this.stared > FORGOTTEN) this.go('busy')
  }

  /** The place to squat: a round cover is gone round as the walker moves, a corner is kept until they come too near */
  private refuge(walker: Walker, far: number): Pt {
    if (this.plan.cover.kind === 'round') return hideAt(this.plan, walker, GOAL)
    if (!this.corner || (far < 2.5 && this.rounded)) {
      hideAt(this.plan, walker, GOAL)
      const next = this.plan.cover.spots.find((spot) => spot.x === GOAL.x && spot.z === GOAL.z) ?? this.plan.cover.spots[0]
      // Changing corners he goes round by the front again
      if (next !== this.corner) this.rounded = false
      this.corner = next
    }
    if (this.rounded) return this.corner
    if (Math.hypot(this.corner.via.x - this.x, this.corner.via.z - this.z) < 0.25) this.rounded = true
    return this.rounded ? this.corner : this.corner.via
  }

  private clear(walker: Walker): boolean {
    return Math.hypot(walker.x - this.plan.spot.x, walker.z - this.plan.spot.z) > SAFE
  }

  private fleeing(dt: number, walker: Walker, far: number) {
    if (this.walk(this.refuge(walker, far), RUN, dt)) this.go('hidden')
  }

  private hidden(dt: number, walker: Walker, far: number) {
    this.walk(this.refuge(walker, far), SIDLE, dt)
    // It is his spot that has to be clear, not where he squats: he would only have to run again
    if (this.clear(walker)) {
      if (this.since > QUIET) this.go('returning')
    } else if (this.since > PATIENCE && far > 2.5) this.go('peeking')
  }

  private peeking(dt: number, walker: Walker, far: number) {
    this.walk(this.refuge(walker, far), SIDLE, dt)
    this.heading = turnTo(this.heading, Math.atan2(walker.x - this.x, walker.z - this.z), dt * 4)
    this.stared = walker.watching > STARE ? this.stared + dt : 0
    if (far < 2.5 || this.stared > 0.9 || this.since > LOOK) this.go(this.clear(walker) && far >= 2.5 ? 'returning' : 'hidden')
  }

  private returning(dt: number, walker: Walker, far: number) {
    if (far < FLEE) return this.go('fleeing')
    // Out from behind a building the way he went in
    const via = this.corner && !this.rounded ? this.corner.via : null
    if (via && Math.hypot(via.x - this.x, via.z - this.z) < 0.25) this.rounded = true
    if (this.walk(via && !this.rounded ? via : this.plan.spot, STROLL * 1.6, dt)) this.go('busy')
  }
}

/** Metres Kertasníkir keeps between himself and the light he is after: he closes to NEAR, and backs off inside SHY */
export const [TRAIL_NEAR, TRAIL_FAR, SHY] = [9, 12, 7]

/**
 * Kertasníkir does not hide: he follows whoever walks past, a little way behind, stops dead when they turn to look
 * and backs away if they come for him. `step` moves a point as far as walls and water allow.
 */
export class TrailMind {
  x: number
  z: number
  heading: number
  state: LadState = 'busy'
  work = 0
  speed = 0
  stride = 0
  readonly crouch = 0
  readonly peek = 0
  gaze = 0
  /** He takes no notice of anybody until they have come this near once */
  private drawn = false

  constructor(readonly plan: LadPlan) {
    this.x = plan.spot.x
    this.z = plan.spot.z
    this.heading = plan.facing
  }

  update(dt: number, walker: Walker, step: (from: Pt, to: Pt) => Pt) {
    const [dx, dz] = [walker.x - this.x, walker.z - this.z]
    const far = Math.hypot(dx, dz) || 1
    this.work += dt
    if (far < TRAIL_FAR + 4) this.drawn = true
    const stared = far < STARE_FROM && walker.watching > STARE
    // Wanted: nearer when they are far, further when they are near; nothing while he is being looked at from a distance
    const want = !this.drawn ? 0 : far < SHY ? -RUN : stared ? 0 : far > TRAIL_FAR ? Math.min(RUN, 1.3 + (far - TRAIL_FAR) * 0.4) : far > TRAIL_NEAR ? 0.7 : 0
    this.state = want < 0 ? 'fleeing' : stared ? 'frozen' : 'busy'
    this.speed += (Math.abs(want) - this.speed) * Math.min(1, dt * 6)
    if (this.speed > 0.02 && want !== 0) {
      const way = Math.sign(want)
      const to = step(this, { x: this.x + (dx / far) * way * this.speed * dt, z: this.z + (dz / far) * way * this.speed * dt })
      this.x = to.x
      this.z = to.z
    } else if (want === 0) this.speed = 0
    // He backs off facing them: the flame is what he is watching
    this.heading = turnTo(this.heading, Math.atan2(dx, dz), dt * 6)
    this.stride += (this.speed * dt) / STRIDE
  }
}

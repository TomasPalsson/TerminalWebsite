/** Which way the mount's head is turned as it was scanned, from straight ahead (radians, + to its left): half to its right */
export const REST = -0.8
/** How far either way of that the head can be turned before the scan's neck gives it away */
export const LIMIT = 1.15
/** Nearer than this (metres) it keeps its eye on the walker; nearer than `NEAR` it says so, but not more often than every `HUSH` seconds */
export const HEED = 45
export const NEAR = 17
const HUSH = 25
/** Yelps in one cry, and seconds from one to the next */
export const YELPS = 7
export const YELP_EVERY = 0.17

const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a))
const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v))

/**
 * The eagle on its rock. A bird does not turn its head smoothly: it holds it still, then snaps it to the next
 * thing. So it picks a new place to look every second or so (the walker, when there is one to heed) and is there
 * in a blink. It cries when somebody comes down to the beach, and bows and cries when a snowball finds it.
 */
export class Eagle {
  /** Where the head is turned, from how the mount holds it, and how far it is thrown back (both radians) */
  turn = 0
  nod = 0
  /** How far it has ducked, 0..1 */
  duck = 0
  private goal = 0
  private hold = 1
  private quiet = HUSH
  private crying = Infinity
  /** A cry has begun that nobody has been told of yet */
  private due = false
  private wasNear = false

  constructor(private readonly random: () => number) {}

  /** Seconds into its cry, or more than the cry is long when it is silent */
  get cry(): number {
    return this.crying
  }

  startle() {
    this.duck = 1
    this.begin()
  }

  private begin() {
    this.crying = 0
    this.quiet = 0
    this.due = true
  }

  /**
   * `bearing` is where the walker is from straight ahead of its breast (radians, + to its left), `far` how far off.
   * Answers true on the frame a cry begins.
   */
  step(dt: number, bearing: number, far: number): boolean {
    this.quiet += dt
    this.crying += dt
    const near = far < NEAR
    if (near && !this.wasNear && this.quiet > HUSH) this.begin()
    this.wasNear = near
    if ((this.hold -= dt) <= 0) this.pick(bearing, far)
    this.turn += clamp(this.goal - this.turn, -9 * dt, 9 * dt)
    const calling = this.crying < YELPS * YELP_EVERY
    // Each yelp throws the head back a little further
    const thrown = calling ? -0.3 - 0.25 * Math.abs(Math.sin((this.crying / YELP_EVERY) * Math.PI)) : 0
    this.nod += (thrown - this.nod) * Math.min(1, dt * 12)
    this.duck = Math.max(0, this.duck - dt / 0.9)
    const begun = this.due
    this.due = false
    return begun
  }

  /** The next thing to look at, and for how long */
  private pick(bearing: number, far: number) {
    const heeding = far < HEED && this.random() < 0.75
    const at = heeding ? wrap(bearing - REST) : (this.random() - 0.5) * 2 * LIMIT
    this.goal = clamp(at, -LIMIT, LIMIT)
    // With somebody about, a look elsewhere is a short one
    this.hold = heeding ? 0.5 + this.random() * 1.2 : far < HEED ? 0.4 + this.random() * 0.8 : 1.5 + this.random() * 3.5
  }
}

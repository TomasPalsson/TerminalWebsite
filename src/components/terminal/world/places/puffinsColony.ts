import { seededRandom } from '../../random'
import { BURROW, STAND, roster, type Ledge } from './puffinsLayout'
import { LOOP_LENGTH, PIECES, chart, flightAt, type Spot } from './puffinsFlight'

/**
 * The puffins' minds. Each has a ledge and a burrow behind it. Left alone it stands about: looks round, shuffles,
 * stretches its wings, rattles bills with its mate; now and then one goes off on a round over the water. One that
 * is reached for waddles into its burrow and looks out of it until it thinks better of you.
 */

export type Act = 'stand' | 'shuffle' | 'stretch' | 'bill' | 'fly' | 'enter' | 'inside' | 'peek' | 'leave'

export type Puffin = Spot & {
  ledge: Ledge
  /** Where on the ledge it stands, and who shares the ledge (or -1) */
  side: number
  mate: number
  /** Which way it faces when nothing is the matter, and which way it faces now */
  rest: number
  yaw: number
  /** On the wing: lying level 0..1, nose up (radians), rolled into the turn (radians) */
  level: number
  pitch: number
  bank: number
  /** Head down and head turned (radians), where the head wants to be turned to, feet thrown forward 0..1 */
  nod: number
  turn: number
  gaze: number
  feet: number
  /** Where the wings are in their beat, how far they are open 0..1 */
  beat: number
  spread: number
  /** Rolled from foot to foot as it waddles (radians), and how far along the ledge it has shuffled */
  rock: number
  drift: number
  act: Act
  /** Seconds in this act, and how long it lasts */
  t: number
  length: number
  /** Seconds until it next does something of its own accord, and until it must fly whether it likes or not */
  wait: number
  go: number
  /** Which side it flies off to: 1 or -1 */
  way: number
  /** How high its round goes, piece by piece: worked out as it takes off (puffinsFlight's `chart`) */
  heights: Float32Array
}

export type ColonyEvent = { kind: 'whirr' | 'growl' | 'land'; bird: number; x: number; z: number }

/** Metres a second on the wing, on foot, and wingbeats (radians a second): a puffin's wings are a blur */
export const SPEED = 10.5
export const WADDLE = 0.24
export const BEAT = 46
/** Seconds between one bird going off for a round and the next, at the least and at the most */
const BETWEEN = [9, 20]
/** How long one looks out of its burrow before it comes out again */
const PEEK = [6, 9]
/** How far in front of the cut face of the bank its feet are then: head and white front out in the air, the rest in the dark */
export const PEEK_OUT = 0.025

/** What a bird may be doing when it is out on its ledge, where a hand can bother it */
const OUT: Act[] = ['stand', 'shuffle', 'stretch', 'bill']

const ease = (from: number, to: number, rate: number, dt: number) => from + (to - from) * Math.min(1, rate * dt)
const [HERE, NEXT]: [Spot, Spot] = [{ x: 0, y: 0, z: 0 }, { x: 0, y: 0, z: 0 }]

export class Colony {
  readonly birds: Puffin[]
  readonly events: ColonyEvent[] = []
  private readonly random: () => number
  /** Seconds until somebody goes for a round */
  private next: number

  constructor(seed = 9) {
    this.random = seededRandom(seed)
    const r = this.random
    this.birds = roster().map(({ ledge, side, mate }, i) => {
      // Two on a ledge stand turned a little towards each other
      const rest = side ? -Math.sign(side) * 0.5 : (r() - 0.5) * 1.4
      return {
        ...{ ledge, side, mate, rest, yaw: rest, x: ledge.x + side, y: ledge.y, z: ledge.z + STAND },
        ...{ level: 0, pitch: 0, bank: 0, nod: 0, turn: 0, gaze: 0, feet: 0, beat: i, spread: 0, rock: 0, drift: 0 },
        ...{ act: 'stand' as Act, t: 0, length: 0, wait: 0.5 + r() * 3, go: Infinity, way: i % 2 ? 1 : -1, heights: new Float32Array(PIECES + 1) },
      }
    })
    this.next = 4 + r() * 5
  }

  /** Where a bird stands when it is standing */
  spot(b: Puffin, out: Spot): Spot {
    out.x = b.ledge.x + b.side + b.drift
    out.y = b.ledge.y
    out.z = b.ledge.z + STAND
    return out
  }

  /** The bird of the first `shown` that stands nearest a point and is free to be bothered, or -1 */
  nearest(x: number, z: number, shown = this.birds.length): number {
    let [best, least] = [-1, Infinity]
    this.birds.forEach((b, i) => {
      const far = Math.hypot(b.x - x, b.z - z)
      if (i < shown && !b.ledge.far && OUT.includes(b.act) && far < least) [best, least] = [i, far]
    })
    return best
  }

  /** Somebody reached for bird `i`: into the burrow with it */
  shoo(i: number) {
    const b = this.birds[i]
    if (!b || b.ledge.far || !OUT.includes(b.act)) return
    b.gaze = 0
    this.begin(b, 'enter', 0)
  }

  /** A fright: every bird that is out on the rock goes off, one after another */
  scare() {
    let after = 0.05
    for (const b of this.birds) {
      if (b.act === 'fly' || b.act === 'inside' || b.act === 'peek' || b.act === 'enter') continue
      b.go = Math.min(b.go, after)
      after += 0.18 + this.random() * 0.25
    }
  }

  private begin(b: Puffin, act: Act, length: number) {
    b.act = act
    b.t = 0
    b.length = length
  }

  private say(kind: ColonyEvent['kind'], b: Puffin) {
    this.events.push({ kind, bird: this.birds.indexOf(b), x: b.x, z: b.z })
  }

  /** Lets `dt` seconds pass for the first `shown` birds; the rest are not there */
  step(dt: number, shown = this.birds.length) {
    this.next -= dt
    if (this.next <= 0) {
      const free = this.birds.filter((b, i) => i < shown && b.act === 'stand' && b.go === Infinity)
      if (free.length && this.birds.every((b) => b.act !== 'fly')) free[Math.floor(this.random() * free.length)].go = 0
      this.next = BETWEEN[0] + this.random() * (BETWEEN[1] - BETWEEN[0])
    }
    for (let i = 0; i < Math.min(shown, this.birds.length); i++) this.live(this.birds[i], dt, shown)
  }

  private live(b: Puffin, dt: number, shown: number) {
    b.t += dt
    if (b.go !== Infinity && b.act !== 'fly') b.go -= dt
    if (b.act === 'fly') this.fly(b, dt)
    else if (b.act === 'enter' || b.act === 'inside' || b.act === 'peek' || b.act === 'leave') this.burrow(b, dt)
    else this.idle(b, dt, shown)
  }

  /** On its ledge: settles from whatever it was doing, and does the small things birds do */
  private idle(b: Puffin, dt: number, shown: number) {
    if (b.go <= 0 && b.act !== 'bill') return this.takeOff(b)
    this.spot(b, HERE)
    b.x = ease(b.x, HERE.x, 6, dt)
    b.z = ease(b.z, HERE.z, 6, dt)
    b.y = HERE.y
    b.level = ease(b.level, 0, 8, dt)
    b.bank = ease(b.bank, 0, 8, dt)
    b.pitch = 0
    b.feet = ease(b.feet, 0, 5, dt)
    b.turn = ease(b.turn, b.gaze, 9, dt)
    if (b.act === 'stand') this.stand(b, dt, shown)
    else if (b.act === 'shuffle') this.shuffle(b, dt)
    else if (b.act === 'stretch') this.stretch(b, dt)
    else this.bill(b, dt)
  }

  private stand(b: Puffin, dt: number, shown: number) {
    const r = this.random
    b.yaw = ease(b.yaw, b.rest, 3, dt)
    b.nod = ease(b.nod, 0, 6, dt)
    b.rock = ease(b.rock, 0, 8, dt)
    b.spread = ease(b.spread, 0, 5, dt)
    b.wait -= dt
    if (b.wait > 0) return
    b.wait = 0.7 + r() * 2.6
    const pick = r()
    const mate = this.birds[b.mate]
    const paired = mate && b.mate < shown && mate.act === 'stand'
    if (pick < 0.6 || (pick >= 0.88 && !paired)) b.gaze = (r() - 0.5) * 2.2
    else if (pick < 0.78) this.begin(b, 'shuffle', 0.7 + r() * 0.5)
    else if (pick < 0.88) this.begin(b, 'stretch', 1.5 + r() * 0.6)
    else for (const one of [b, mate]) this.begin(one, 'bill', 2.4 + r() * 0.1)
    if (b.act === 'shuffle') b.way = -b.way
  }

  /** A few steps along the ledge and a new way to face */
  private shuffle(b: Puffin, dt: number) {
    const room = b.side ? 0.035 : 0.1
    b.drift = Math.min(room, Math.max(-room, b.drift + b.way * 0.09 * dt))
    b.rock = Math.sin(b.t * 15) * 0.13
    b.rest += b.way * 0.5 * dt
    b.yaw = ease(b.yaw, b.rest, 5, dt)
    if (b.t >= b.length) this.begin(b, 'stand', 0)
  }

  /** Stands tall and beats its wings where it is */
  private stretch(b: Puffin, dt: number) {
    const k = Math.min(1, b.t / 0.25, (b.length - b.t) / 0.3)
    b.spread = Math.max(0, k)
    b.beat += BEAT * 0.55 * dt
    b.nod = -0.2 * b.spread
    if (b.t >= b.length) this.begin(b, 'stand', 0)
  }

  /** Turned to its mate, the two knock their bills together from side to side */
  private bill(b: Puffin, dt: number) {
    const k = Math.min(1, b.t / 0.4, (b.length - b.t) / 0.4)
    b.yaw = ease(b.yaw, b.side < 0 ? Math.PI / 2 : -Math.PI / 2, 6, dt)
    b.gaze = Math.max(0, k) * Math.sin(b.t * 17) * 0.34 * Math.sign(b.side)
    b.nod = 0.22 * Math.max(0, k)
    if (b.t >= b.length) {
      b.gaze = 0
      this.begin(b, 'stand', 0)
    }
  }

  private takeOff(b: Puffin) {
    b.go = Infinity
    b.drift = 0
    b.rock = 0
    chart(this.spot(b, HERE), b.way, b.heights)
    this.begin(b, 'fly', (LOOP_LENGTH / SPEED) * (0.94 + this.random() * 0.12))
    this.say('whirr', b)
  }

  /** Round over the water and back: where it is, which way it points, and its feet out in front at the last */
  private fly(b: Puffin, dt: number) {
    const s = Math.min(1, b.t / b.length)
    this.spot(b, HERE)
    const at = flightAt(HERE, s, b.way, b.heights, NEXT)
    const [dx, dy, dz] = [at.x - b.x, at.y - b.y, at.z - b.z]
    if (Math.hypot(dx, dz) > 1e-4) {
      b.yaw = Math.atan2(dx, dz)
      b.pitch = ease(b.pitch, Math.atan2(dy, Math.hypot(dx, dz)), 6, dt)
    }
    b.x = at.x
    b.y = at.y
    b.z = at.z
    // It lies level a moment after it leaves and stands up into the air to stop
    const landing = Math.max(0, (s - 0.93) / 0.07)
    b.level = Math.min(1, b.t / 0.3) * (1 - landing)
    b.bank = 0.42 * b.way * b.level
    b.feet = landing
    b.spread = 1
    b.beat += BEAT * dt
    b.nod = 0
    b.gaze = 0
    b.turn = ease(b.turn, 0, 8, dt)
    if (s < 1) return
    this.say('land', b)
    this.begin(b, 'stand', 0)
    b.wait = 1 + this.random()
  }

  /** In at the mouth of the burrow, round inside it where nobody sees, out with the head, and at last all the way out */
  private burrow(b: Puffin, dt: number) {
    const face = b.ledge.z + BURROW.face
    b.spread = ease(b.spread, 0, 6, dt)
    b.go = Infinity
    if (b.act === 'enter' || b.act === 'leave') {
      const [tx, tz] = b.act === 'enter' ? [b.ledge.x, face - BURROW.deep] : [this.spot(b, HERE).x, HERE.z]
      // It makes for the middle of the ledge first: the mouth is narrow
      const lined = Math.abs(b.x - b.ledge.x) < 0.02 || b.act === 'leave' || b.z < face + 0.05
      const [gx, gz] = lined ? [tx, tz] : [b.ledge.x, b.z]
      const far = Math.hypot(gx - b.x, gz - b.z)
      const pace = Math.min(far, WADDLE * dt)
      if (far > 1e-4) {
        b.x += ((gx - b.x) / far) * pace
        b.z += ((gz - b.z) / far) * pace
        if (b.act === 'enter' || b.z > face + 0.06) b.yaw = ease(b.yaw, Math.atan2(gx - b.x, gz - b.z), 7, dt)
      }
      b.rock = Math.sin(b.t * 15) * 0.14
      b.nod = ease(b.nod, b.z < face + 0.12 ? 0.45 : 0.1, 6, dt)
      b.gaze = 0
      b.turn = ease(b.turn, 0, 8, dt)
      if (far - pace > 1e-3) return
      if (b.act === 'enter') return this.begin(b, 'inside', 0.8)
      b.rest = (this.random() - 0.5) * 1.2
      this.begin(b, 'stand', 0)
      b.wait = 1
      return
    }
    b.rock = 0
    b.yaw = 0
    if (b.act === 'inside') {
      if (b.t < b.length) return
      this.say('growl', b)
      return this.begin(b, 'peek', PEEK[0] + this.random() * (PEEK[1] - PEEK[0]))
    }
    // Head and shoulders out of the dark, looking this way and that
    b.z = ease(b.z, face + PEEK_OUT, 3, dt)
    b.nod = ease(b.nod, 0.12, 4, dt)
    b.wait -= dt
    if (b.wait <= 0) {
      b.gaze = (this.random() - 0.5) * 1.8
      b.wait = 0.6 + this.random() * 1.4
    }
    b.turn = ease(b.turn, b.gaze, 9, dt)
    if (b.t >= b.length) this.begin(b, 'leave', 0)
  }
}

import { HOME, LAND, type Ground, type Spot } from './reindeerGround'

/**
 * What a small herd of reindeer does, with no graphics in it. Left alone they graze, scrape the snow away with a fore
 * hoof, lift their heads now and then and shift to a fresh patch. When somebody comes within sight every head goes
 * up; nearer, and the whole herd moves off, at a walk and then a trot, as fast as it takes to stay out of reach, and
 * only over open ground. Left in peace they graze again, and in the end go back to where they like to be.
 * Feed it `step(dt, visitor)`; read `deer`; drain `events`.
 */

/** They look up at somebody this close, metres from the nearest of them */
export const NOTICE = 25
/** Nearer than this they move off; nearer than KEEP_NEAR they trot */
export const KEEP_FAR = 15
export const KEEP_NEAR = 10
/** Metres a second; the walker manages 3.1 */
export const WALK = 1.25
export const TROT = 5.6
/** How far from the middle of the herd one grazes, and how close two will stand */
export const SPREAD = 5.5
const APART = 2.2
/** Seconds somebody has to keep still, or away, before they put their heads down again */
export const SETTLE = 10
/** However they are driven they stay within this of home: it is their hill, and they go round it rather than leave it */
export const RANGE = 60
/** Left alone this long, with nobody within FAR_AWAY, they drift back home */
const HOMESICK = 40
const FAR_AWAY = 45

export type Mood = 'calm' | 'wary' | 'moving' | 'homing'
type Doing = 'graze' | 'scrape' | 'look' | 'shift'
export type HerdEvent = { kind: 'grunt'; deer: number }

const smooth = (k: number) => {
  const c = Math.min(1, Math.max(0, k))
  return c * c * (3 - 2 * c)
}
const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a))
const ease = (dt: number, rate: number) => 1 - Math.exp(-dt * rate)
const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v))

/**
 * How fast the herd goes for somebody `d` metres from its nearest animal: not at all beyond KEEP_FAR, a walk just
 * inside it, a trot by KEEP_NEAR. A herd already on the move keeps walking a little further out, so it does not
 * stop and start on the line.
 */
export function paceFor(d: number, moving = false): number {
  if (d >= KEEP_FAR) return moving && d < KEEP_FAR + 2 ? WALK * 0.7 : 0
  const walk = WALK * (0.7 + 0.3 * smooth((KEEP_FAR - d) / 2))
  return walk + (TROT - walk) * smooth((12.5 - d) / (12.5 - KEEP_NEAR))
}

const HEADINGS = 16
/** How far ahead the way is tried, and what closed ground there costs */
const AHEAD = [5, 10, 16, 24]
const COST = [2, 1, 0.7, 0.4]

/** A way that leads this close past whoever is being avoided costs as much as closed ground */
const SHY = 8

/**
 * The way to go from `from`: as near the bearing `wish` as open ground allows, rather the way it is going (`now`)
 * than a new one, and not close past `shun` if there is another. All bearings are radians from +z towards +x.
 */
export function steer(from: Spot, wish: number, now: number, ground: Ground, shun: Spot | null = null): number {
  let [best, top] = [wish, -Infinity]
  for (let k = 0; k < HEADINGS; k++) {
    const a = wish + (k * 2 * Math.PI) / HEADINGS
    let score = Math.cos(a - wish) + 0.25 * Math.cos(a - now)
    if (shun && Math.hypot(from.x + Math.sin(a) * 6 - shun.x, from.z + Math.cos(a) * 6 - shun.z) < SHY) score -= 1.5
    for (let i = 0; i < AHEAD.length; i++) {
      if (!ground.open(from.x + Math.sin(a) * AHEAD[i], from.z + Math.cos(a) * AHEAD[i])) score -= COST[i]
    }
    if (score > top) [best, top] = [a, score]
  }
  return best
}

/** How quickly a head settles where it is wanted, a second: most of the way in about 0.8 s going up, twice that going down */
const HEAD_UP = 5
const HEAD_DOWN = 2.6

/**
 * A head on a long neck has weight: it is set moving and brought to rest, not snapped up. This is a spring that
 * never swings past, worked out exactly so that a long frame cannot throw it.
 */
export function raise(deer: Deer, to: number, dt: number) {
  const rate = to > deer.head ? HEAD_UP : HEAD_DOWN
  const off = deer.head - to
  const drift = deer.headPace + rate * off
  const fade = Math.exp(-rate * dt)
  deer.head = to + (off + drift * dt) * fade
  deer.headPace = (drift - rate * (off + drift * dt)) * fade
}

/** One animal: where it is and how it holds itself */
export class Deer {
  heading: number
  /** Metres a second as it actually moves, radians a second it is turning, metres walked since the start */
  speed = 0
  turn = 0
  travelled = 0
  /** 0 muzzle in the snow … 1 head high */
  head = 0.05
  /** How fast the head is on its way up, a second */
  headPace = 0
  /** Turn of the head from straight ahead, radians */
  gaze = 0
  /** 0..1 how hard it is scraping at the snow, and with which fore hoof: 1 left, -1 right */
  scrape = 0
  hoof: 1 | -1 = 1
  doing: Doing = 'graze'
  /** Seconds of this left; seconds until it notices what the others have; where it means to look */
  until: number
  notices = 0
  glance = 0

  /** `ox`, `oz`: its own patch, metres from the middle of the herd */
  constructor(public x: number, public z: number, public ox: number, public oz: number, random: () => number) {
    this.heading = random() * Math.PI * 2
    this.until = 2 + random() * 9
    this.hoof = random() < 0.5 ? 1 : -1
  }
}

/** The herd: one mind for where it goes, and each animal's own for what it does there */
export class Herd {
  readonly deer: Deer[]
  readonly events: HerdEvent[] = []
  /** The middle of where they are, or are bound for */
  readonly site: Spot
  mood: Mood = 'calm'
  /** Which way the herd is going, and how fast */
  bearing = 0
  pace = 0
  private eye: Spot = { x: 0, z: 0 }
  private seen = false
  private eyeSpeed = 0
  private quiet = SETTLE
  private alone = 0
  private nearest = 0
  private readonly ground: Ground

  constructor(count: number, private readonly random: () => number, land: Ground = LAND, private readonly home: Spot = HOME) {
    this.ground = { height: land.height, open: (x, z) => Math.hypot(x - home.x, z - home.z) < RANGE && land.open(x, z) }
    this.site = { x: home.x, z: home.z }
    this.deer = []
    for (let i = 0; i < count; i++) {
      const deer = new Deer(home.x, home.z, 0, 0, random)
      this.deer.push(deer)
      this.patch(deer, 0)
      deer.x = home.x + deer.ox
      deer.z = home.z + deer.oz
    }
  }

  /** Metres from somebody to the nearest of them */
  distanceTo(v: Spot): number {
    let best = Infinity
    this.deer.forEach((deer, i) => {
      const d = Math.hypot(deer.x - v.x, deer.z - v.z)
      if (d < best) [best, this.nearest] = [d, i]
    })
    return best
  }

  /** A fresh patch for one of them: on open ground, clear of the others', at least `walk` metres from where it stands */
  private patch(deer: Deer, walk: number): boolean {
    for (let k = 0; k < 16; k++) {
      const a = this.random() * Math.PI * 2
      const r = Math.sqrt(this.random()) * SPREAD
      const [ox, oz] = [Math.sin(a) * r, Math.cos(a) * r]
      const [x, z] = [this.site.x + ox, this.site.z + oz]
      if (!this.ground.open(x, z) || Math.hypot(x - deer.x, z - deer.z) < walk) continue
      if (this.deer.some((other) => other !== deer && Math.hypot(other.ox - ox, other.oz - oz) < APART)) continue
      deer.ox = ox
      deer.oz = oz
      return true
    }
    return false
  }

  step(dt: number, visitor: Spot | null) {
    const dtc = Math.min(dt, 0.25)
    if (!(dtc > 0)) return
    const d = visitor ? this.distanceTo(visitor) : Infinity
    if (visitor) {
      const moved = this.seen ? Math.hypot(visitor.x - this.eye.x, visitor.z - this.eye.z) : 0
      this.eyeSpeed += (moved / dtc - this.eyeSpeed) * ease(dtc, 3)
      this.eye.x = visitor.x
      this.eye.z = visitor.z
      this.seen = true
    }
    this.feel(d, dtc)
    this.travel(d, dtc)
    for (const deer of this.deer) this.drive(deer, dtc)
  }

  private become(mood: Mood) {
    if (mood === this.mood) return
    if (mood === 'moving') this.events.push({ kind: 'grunt', deer: this.nearest })
    if (mood === 'wary' && this.mood === 'calm') {
      // The nearest sees first; the rest take their cue from it
      this.deer.forEach((deer, i) => (deer.notices = i === this.nearest ? 0 : 0.3 + this.random() * 1.4))
    }
    if (mood === 'calm') for (const deer of this.deer) this.graze(deer, 1 + this.random() * 5)
    this.mood = mood
  }

  /** What the herd makes of somebody `d` metres off */
  private feel(d: number, dt: number) {
    const stirring = d < NOTICE && this.eyeSpeed > 0.4
    this.quiet = stirring ? 0 : this.quiet + dt
    this.alone = d > FAR_AWAY ? this.alone + dt : 0
    const strayed = Math.hypot(this.site.x - this.home.x, this.site.z - this.home.z)
    if (d < KEEP_FAR) return this.become('moving')
    if (this.mood === 'moving') {
      if (paceFor(d, true) === 0) this.become('wary')
    } else if (this.mood === 'wary') {
      if (d > NOTICE + 3 || this.quiet > SETTLE) this.become('calm')
    } else if (stirring) this.become('wary')
    else if (this.mood === 'calm' && this.alone > HOMESICK && strayed > 8) this.become('homing')
    else if (this.mood === 'homing' && strayed < 2.5) this.become('calm')
  }

  /** Brings the middle of the herd back among its animals when they could not follow it, and says how far out it was */
  private gather(dt: number): number {
    let [x, z] = [0, 0]
    for (const deer of this.deer) {
      x += (deer.x - deer.ox) / this.deer.length
      z += (deer.z - deer.oz) / this.deer.length
    }
    const lag = Math.hypot(x - this.site.x, z - this.site.z)
    const k = ease(dt, 0.8) * smooth((lag - 2) / 4)
    const [nx, nz] = [this.site.x + (x - this.site.x) * k, this.site.z + (z - this.site.z) * k]
    if (k > 0 && this.ground.open(nx, nz)) {
      this.site.x = nx
      this.site.z = nz
    }
    return lag
  }

  /** Moves the middle of the herd: away from whoever pushes it, or home; never faster than the herd can follow */
  private travel(d: number, dt: number) {
    const [toX, toZ] = [this.home.x - this.site.x, this.home.z - this.site.z]
    const moving = this.mood === 'moving'
    const want = moving ? paceFor(d, true) : this.mood === 'homing' ? WALK * 0.8 * smooth(Math.hypot(toX, toZ) / 4 + 0.2) : 0
    const wish = moving ? Math.atan2(this.site.x - this.eye.x, this.site.z - this.eye.z) : Math.atan2(toX, toZ)
    if (want > 0) {
      const way = steer(this.site, wish, this.bearing, this.ground, moving ? this.eye : null)
      // From a stand it sets off the right way at once; under way it comes round
      this.bearing = this.pace < 0.1 ? way : this.bearing + clamp(wrap(way - this.bearing), -1.6 * dt, 1.6 * dt)
    }
    this.pace += (want - this.pace) * ease(dt, want > this.pace ? 3.2 : 1.1)
    const lag = this.gather(dt)
    if (this.pace < 0.02) return
    const go = this.pace * dt * (1 - 0.8 * smooth((lag - 5) / 6))
    const [x, z] = [this.site.x + Math.sin(this.bearing) * go, this.site.z + Math.cos(this.bearing) * go]
    if (this.ground.open(x, z)) {
      this.site.x = x
      this.site.z = z
    } else this.bearing = steer(this.site, wish, this.bearing, this.ground, moving ? this.eye : null)
  }

  private graze(deer: Deer, seconds: number) {
    deer.doing = 'graze'
    deer.until = seconds
  }

  /** What one animal does with its time while nobody troubles it; answers how it wants to hold its head */
  private idle(deer: Deer, dt: number): number {
    deer.until -= dt
    if (deer.doing === 'shift') return 0.5
    if (deer.until > 0) return deer.doing === 'look' ? 1 : deer.doing === 'scrape' ? 0.2 : 0.02
    if (deer.doing !== 'graze') {
      this.graze(deer, 5 + this.random() * 9)
      return 0.02
    }
    const roll = this.random()
    if (roll < 0.32) {
      deer.doing = 'scrape'
      deer.until = 2.2 + this.random() * 1.6
      deer.hoof = this.random() < 0.5 ? 1 : -1
    } else if (roll < 0.55) {
      deer.doing = 'look'
      deer.until = 2 + this.random() * 2.5
      deer.glance = (this.random() - 0.5) * 1.8
    } else if (roll < 0.85 && this.patch(deer, 1.5)) deer.doing = 'shift'
    else this.graze(deer, 4 + this.random() * 8)
    return 0.02
  }

  /** Head and eyes of one animal for the mood the herd is in */
  private carry(deer: Deer, dt: number) {
    const going = this.mood === 'moving' || this.mood === 'homing'
    const rel = wrap(Math.atan2(this.eye.x - deer.x, this.eye.z - deer.z) - deer.heading)
    let [head, gaze] = [0.02, 0]
    if (going) {
      head = 0.62 + 0.16 * smooth((this.pace - WALK) / 2)
      deer.doing = 'graze'
    } else if (this.mood === 'wary' && (deer.notices -= dt) <= 0) {
      ;[head, gaze] = [1, clamp(rel, -1.25, 1.25)]
      deer.doing = 'graze'
    } else {
      head = this.idle(deer, dt)
      gaze = deer.doing === 'look' ? deer.glance : 0
    }
    raise(deer, head, dt)
    deer.gaze += (gaze - deer.gaze) * ease(dt, 3)
    deer.scrape += ((deer.doing === 'scrape' && !going ? 1 : 0) - deer.scrape) * ease(dt, 5)
    return rel
  }

  /** One animal for one step: head, then feet */
  private drive(deer: Deer, dt: number) {
    const rel = this.carry(deer, dt)
    // On the move they close up: half as far apart at a trot as when they graze
    const close = 1 - 0.5 * smooth(this.pace / 3)
    const [ex, ez] = [this.site.x + deer.ox * close - deer.x, this.site.z + deer.oz * close - deer.z]
    const off = Math.hypot(ex, ez)
    let [vx, vz] = [0, 0]
    if (this.pace > 0.05) {
      // With the herd, and making up what it has fallen behind or strayed aside
      const pull = Math.min(0.9, 2.6 / Math.max(off, 1e-3))
      vx = Math.sin(this.bearing) * this.pace + ex * pull
      vz = Math.cos(this.bearing) * this.pace + ez * pull
    } else if (off > 0.35 && deer.doing !== 'scrape') {
      const amble = Math.min(0.9, off * 1.2) / off
      vx = ex * amble
      vz = ez * amble
    } else if (deer.doing === 'shift') this.graze(deer, 5 + this.random() * 9)
    const [ax, az] = [deer.x - this.eye.x, deer.z - this.eye.z]
    const near = Math.hypot(ax, az)
    if (this.seen && near < KEEP_NEAR - 1 && near > 1e-3) {
      // Whatever the herd does, nobody gets this close to one of them
      vx += (ax / near) * (KEEP_NEAR - 1 - near) * 0.9
      vz += (az / near) * (KEEP_NEAR - 1 - near) * 0.9
    }
    const want = Math.hypot(vx, vz)
    // Standing and watched from behind, it comes round far enough to see
    const facing = this.mood === 'wary' && deer.notices <= 0 && Math.abs(rel) > 1.3 ? deer.heading + rel - Math.sign(rel) * 0.9 : deer.heading
    this.move(deer, dt, want > 0.05 ? Math.atan2(vx, vz) : facing, want > 0.05 ? want : 0)
  }

  /** Turns towards `aim` and goes at `speed`, on open ground only and clear of the others */
  private move(deer: Deer, dt: number, aim: number, speed: number) {
    const before = deer.heading
    const diff = wrap(aim - deer.heading)
    const rate = speed > 0.05 ? 2.2 + 0.5 * speed : 0.7
    deer.heading += clamp(diff, -rate * dt, rate * dt)
    const go = speed * Math.max(0.15, Math.cos(wrap(aim - deer.heading))) * dt
    let [x, z] = [deer.x + Math.sin(deer.heading) * go, deer.z + Math.cos(deer.heading) * go]
    for (const other of this.deer) {
      const [dx, dz] = [x - other.x, z - other.z]
      const gap = Math.hypot(dx, dz)
      if (other === deer || gap > 1.5 || gap < 1e-3) continue
      x += (dx / gap) * (1.5 - gap) * Math.min(1, dt * 3)
      z += (dz / gap) * (1.5 - gap) * Math.min(1, dt * 3)
    }
    // Ground it may not tread it goes round, to whichever side is open
    for (let k = 1; k < 11 && go > 0 && !this.ground.open(x, z); k++) {
      const a = deer.heading + (k % 2 ? 1 : -1) * Math.ceil(k / 2) * 0.55
      ;[x, z] = [deer.x + Math.sin(a) * go, deer.z + Math.cos(a) * go]
    }
    const moved = this.ground.open(x, z) ? Math.hypot(x - deer.x, z - deer.z) : 0
    if (moved > 0) {
      deer.x = x
      deer.z = z
    }
    deer.speed += (moved / dt - deer.speed) * ease(dt, 8)
    deer.travelled += moved
    deer.turn += (wrap(deer.heading - before) / dt - deer.turn) * ease(dt, 6)
  }
}

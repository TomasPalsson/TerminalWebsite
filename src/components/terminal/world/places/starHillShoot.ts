/** A shooting star: a head and a trail of points racing along a short arc of the sky */
export type Shoot = {
  live: boolean
  /** Clock time it began, and when the next may begin */
  t0: number
  next: number
  from: [number, number, number]
  to: [number, number, number]
}

export const newShoot = (firstAt: number): Shoot => ({ live: false, t0: 0, next: firstAt, from: [0, 1, 0], to: [0, 1, 0] })

export const SECONDS = 1.1
const TRAIL_SPACING = 0.022
const HEAD_SIZE = 15
/** Seconds between shooting stars, shortest and longest */
const GAP: [number, number] = [6, 15]

const SPOT: [number, number, number] = [0, 0, 0]

const normalise = (v: [number, number, number]) => {
  const l = Math.hypot(v[0], v[1], v[2]) || 1
  v[0] /= l
  v[1] /= l
  v[2] /= l
}

/** Starts one when it is time and the constellations are showing; ends it when it has crossed */
export function stepShoot(s: Shoot, now: number, showing: boolean, random: () => number) {
  if (s.live && now - s.t0 > SECONDS + 0.2) {
    s.live = false
    s.next = now + GAP[0] + random() * (GAP[1] - GAP[0])
  }
  if (s.live || !showing || now < s.next) return
  // Somewhere high, falling a quarter of a radian one way
  const [az, alt, heading] = [random() * 6.283, 0.6 + random() * 0.6, random() * 6.283]
  s.from = [Math.sin(az) * Math.cos(alt), Math.sin(alt), -Math.cos(az) * Math.cos(alt)]
  s.to = [s.from[0] + Math.cos(heading) * 0.3, s.from[1] - Math.abs(Math.sin(heading)) * 0.22, s.from[2] + Math.sin(heading) * 0.3]
  normalise(s.from)
  normalise(s.to)
  s.live = true
  s.t0 = now
}

/** Writes the points of the head and trail into the star buffers at `first`, `count` of them */
export function writeStreak(s: Shoot, now: number, pos: Float32Array, size: Float32Array, first: number, count: number, radius: number) {
  for (let j = 0; j < count; j++) {
    const u = (now - s.t0) / SECONDS - j * TRAIL_SPACING
    const at = first + j
    if (!s.live || u < 0 || u > 1) {
      size[at] = 0
      continue
    }
    SPOT[0] = s.from[0] + (s.to[0] - s.from[0]) * u
    SPOT[1] = s.from[1] + (s.to[1] - s.from[1]) * u
    SPOT[2] = s.from[2] + (s.to[2] - s.from[2]) * u
    normalise(SPOT)
    pos[at * 3] = SPOT[0] * radius
    pos[at * 3 + 1] = SPOT[1] * radius
    pos[at * 3 + 2] = SPOT[2] * radius
    // Fades in, then out; the tail thins
    size[at] = HEAD_SIZE * Math.sqrt(Math.sin(Math.PI * u)) * (1 - j / count) ** 1.5
  }
}

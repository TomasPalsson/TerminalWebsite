import type { Place } from './sceneStore'
import { SEA_LEVEL, groundAt } from './world/terrain'

type Vec3 = [number, number, number]

/** One continuous camera move: from → to, looking from → to */
export type Shot = {
  id: string
  caption: string
  from: Vec3
  to: Vec3
  look: [Vec3, Vec3]
  /** Shows the wall behind the desk, which phones do not have */
  desktop?: boolean
  /** Where it is shot; indoors unless it says otherwise */
  place?: Place
}

export const SHOT_SECONDS = 6.5
/** Each end of a shot spends this long in black */
const CUT_SECONDS = 0.45

export const SHOTS: Shot[] = [
  { id: 'window', caption: 'Kópavogur, 64° north', from: [-0.5, 1.02, 0.5], to: [0.35, 1.08, 0.35], look: [[-0.4, 1.02, -0.8], [0.3, 1.14, -0.8]] },
  { id: 'cat', caption: 'Process 9, sleeping', from: [-0.42, 0.74, 0.62], to: [-0.12, 0.78, 0.66], look: [[-0.08, 0.66, 0.14], [-0.06, 0.67, 0.14]] },
  { id: 'keys', caption: 'A terminal that really runs', from: [-0.5, 0.2, 1.12], to: [0.22, 0.42, 1.16], look: [[-0.05, 0.0, 0.4], [0, 0.2, 0.25]] },
  { id: 'bench', caption: 'The bench', from: [1.12, 0.2, 0.86], to: [0.72, 0.3, 0.72], look: [[0.8, 0.1, -0.1], [0.72, 0.12, -0.15]] },
  { id: 'posters', caption: 'Things built', from: [-0.85, 0.75, 3.2], to: [-0.85, 0.8, 1.3], look: [[-3.2, 0.82, 2.5], [-3.2, 0.82, 1.0]] },
  { id: 'hifi', caption: 'Side A', from: [-1.75, 0.35, 2.85], to: [-1.85, 0.2, 1.75], look: [[-2.9, -0.1, 2.0], [-2.9, -0.08, 1.4]] },
  { id: 'sofa', caption: 'Somewhere to think', from: [0.35, 0.8, 2.9], to: [0.65, 0.6, 2.5], look: [[2.7, 0.05, 1.0], [2.8, 0.15, 1.0]] },
  { id: 'fire', caption: 'The warm end', from: [0.5, 0.15, 3.1], to: [-0.12, -0.08, 3.75], look: [[-0.25, -0.15, 5], [-0.28, -0.32, 5]], desktop: true },
  { id: 'reading', caption: 'After hours', from: [0.2, 0.7, 2.0], to: [0.75, 0.6, 2.5], look: [[0.3, 0.4, 5.2], [1.4, 0.35, 5.2]], desktop: true },
  { id: 'room', caption: 'And outside?', from: [-1.5, 1.25, 4.4], to: [0.1, 0.95, 3.5], look: [[0, 0.75, -0.8], [0, 0.82, 0]] },
]

/** A point so many metres over the ground outdoors */
const over = (x: number, up: number, z: number): Vec3 => [x, groundAt(x, z) + up, z]
const outside = (id: string, caption: string, from: Vec3, to: Vec3, look: [Vec3, Vec3]): Shot => ({ id, caption, from, to, look, place: 'world' })

/** The second half, cut to the second half of the music: quiet, then gathering, then everything */
export const OUTDOOR_SHOTS: Shot[] = [
  outside('out-cabin', 'Through the door', over(3.2, 1.1, 17), over(1.2, 1.5, 12.5), [[-0.6, 0.9, 4], [-0.9, 1.1, 4]]),
  outside('out-fire', 'A fire somebody left', over(-11, 0.8, -8.4), over(-12.6, 1.0, -9.6), [over(-15, 0.6, -13), over(-15, 0.9, -13.5)]),
  outside('out-spring', 'Thirty-eight degrees, all year', over(21.5, 1.6, -7.5), over(23.6, 1.0, -9.6), [over(27, 0.1, -14), over(28, 0.8, -18)]),
  outside('out-horses', 'Five gaits', over(4.5, 1.4, 25), over(6.8, 1.6, 26.6), [over(15, 1.0, 34), over(15, 1.1, 34)]),
  outside('out-elves', 'Nobody lives here. Officially.', over(60, 1.7, 53), over(63.3, 0.9, 57), [over(66, 1.6, 60), over(66, 0.9, 60)]),
  outside('out-cave', 'It sings if you touch it', over(67, 2.3, -18.6), over(74.6, 1.6, -19.6), [over(78, 2.6, -20), over(83, 1.6, -20)]),
  outside('out-pier', 'Somebody is always fishing', [13, SEA_LEVEL + 2.4, -50], [10.5, SEA_LEVEL + 1.7, -54], [[6, SEA_LEVEL + 1.2, -54], [4, SEA_LEVEL + 1.3, -60]]),
  outside('out-lighthouse', 'Last light before Greenland', over(-40, 3, -36), over(-46, 6, -39), [over(-62, 9, -50), over(-62, 12, -50)]),
  outside('out-whale', 'She comes by on clear nights', [-6, SEA_LEVEL + 4, -52], [2, SEA_LEVEL + 3, -58], [[6, SEA_LEVEL + 1.5, -88], [6, SEA_LEVEL + 4, -88]]),
  outside('out-home', 'Make yourself at home', over(5, 5, 27), over(1, 10, 34), [[0, 2.5, 2], [0, 12, -30]]),
]

/** Those indoors, for this device */
export const roomShots = (touch: boolean) => (touch ? SHOTS.filter((s) => !s.desktop) : SHOTS)
export const shotsFor = (touch: boolean) => [...roomShots(touch), ...OUTDOOR_SHOTS]

export type Frame = { shot: Shot; index: number; position: Vec3; target: Vec3; black: number }

const mix = (a: Vec3, b: Vec3, k: number): Vec3 => [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k]

/** Where the camera is `seconds` into the film, or null once it is over. `still` holds each shot for those who get motion sick. */
export function frameAt(shots: Shot[], seconds: number, still = false): Frame | null {
  const index = Math.floor(seconds / SHOT_SECONDS)
  const shot = shots[index]
  if (!shot) return null
  const into = seconds - index * SHOT_SECONDS
  const t = into / SHOT_SECONDS
  // Nearly constant speed with soft ends: cuts hide the rest
  const k = still ? 0.5 : t + (t * t * (3 - 2 * t) - t) * 0.5
  const black = Math.max(0, 1 - Math.min(into, SHOT_SECONDS - into) / CUT_SECONDS)
  return { shot, index, position: mix(shot.from, shot.to, k), target: mix(...shot.look, k), black }
}

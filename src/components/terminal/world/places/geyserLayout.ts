import type { Solid } from '../colliders'
import { WIND } from '../heath'
import { groundAt, noise2, smoothstep } from '../terrain'

/**
 * Where the geyser is and how big everything about it is. It has a frame of its own: the middle of its vent is the
 * origin, y is up from the snow there. It stands on the flat east of the farm, clear of the wood's outliers.
 */

/** The vent, in the world's metres */
export const SITE = { x: 75, z: 14 } as const
export const GROUND = groundAt(SITE.x, SITE.z)

/** The sinter the water has built: how far out it reaches, how high its rim stands over the snow, how deep the bowl is */
export const MOUND = { r: 5.4, rim: 0.5, bowl: 1.9 } as const
/** The pool: from the middle to the rim of the bowl, and the pipe at the bottom of it that the water comes up */
export const POOL = { r: 1.35, throat: 0.34 } as const
/** The water stands this high above the snow when the bowl is full */
export const WATER = MOUND.rim - 0.1

/** The posts of the ring that keeps people back, and the rope between them */
export const RING = { r: 6.9, posts: 14, tall: 0.78, sag: 0.17 } as const

/** Which way the wind carries what the geyser throws up, as an angle round the vent */
export const DOWNWIND = Math.atan2(WIND[1], WIND[0])
/** The three ways the overflow takes down the apron, as angles round the vent: the first is the one the wind helps */
export const RUNS = [DOWNWIND + 0.25, DOWNWIND + 2.4, DOWNWIND - 2.0] as const

/** How much a spot `r` metres from the vent towards `angle` is in one of those runs, 0..1: each wanders a little on its way down */
export function runAt(angle: number, r: number): number {
  return Math.max(
    ...RUNS.map((run, n) => {
      const off = angle - run - 0.14 * Math.sin(r * 1.7 + n * 2.1)
      return smoothstep(0.3, 0.07, Math.abs(off - Math.PI * 2 * Math.round(off / (Math.PI * 2))))
    })
  )
}

/** Where the sign with its name stands: outside the rope, on the side one comes from the farm */
export const SIGN = { x: SITE.x - RING.r - 1.6, z: SITE.z + 0.9 } as const

/** How far the sinter reaches towards `angle`: no two sides of it are alike */
export function reachAt(angle: number): number {
  return MOUND.r * (0.82 + 0.3 * noise2(Math.cos(angle) * 1.3 + 40, Math.sin(angle) * 1.3 + 11))
}

/** The shape of the bowl alone: how far below its rim the stone is, `r` metres from the middle of the vent */
export function bowlAt(r: number): number {
  if (r <= POOL.throat) return MOUND.bowl
  const k = Math.min(1, (r - POOL.throat) / (POOL.r - POOL.throat))
  // Steep at the pipe, easing out to the lip
  return MOUND.bowl * 0.62 * (1 - k) ** 1.8
}

/** How wide the water is when its surface has sunk `down` metres below the rim: the bowl narrows to the pipe */
export function widthAt(down: number): number {
  const k = Math.min(1, Math.max(0, down / (MOUND.bowl * 0.62)))
  return POOL.throat + (POOL.r - POOL.throat) * (1 - k ** (1 / 1.8))
}

/**
 * Height of the sinter over the snow at a spot of the geyser's frame: a bowl, a lip, and a long low apron that the
 * overflow has laid down in rippled steps. Under the snow where the apron has run out.
 */
export function sinterAt(x: number, z: number): number {
  const r = Math.hypot(x, z)
  if (r < POOL.r) return MOUND.rim - bowlAt(r)
  const reach = reachAt(Math.atan2(z, x))
  const out = smoothstep(POOL.r + 0.15, reach, r)
  const apron = MOUND.rim * (1 - out) ** 1.5
  // Rimstone: every few centimetres of fall the water has left a little dam
  const steps = 0.022 * Math.sin(apron * 95 + 5 * noise2(x * 0.9, z * 0.9)) * (1 - out) * smoothstep(POOL.r, POOL.r + 0.6, r)
  const rough = 0.05 * (noise2(x * 1.7 + 3, z * 1.7) - 0.5) * smoothstep(POOL.r, POOL.r + 1, r)
  return apron + steps + rough - 0.12 * out * out * out
}

/** Where post `i` of the ring stands, in the geyser's frame */
export function postAt(i: number): { x: number; z: number } {
  const a = (i / RING.posts) * Math.PI * 2 + 0.2
  const r = RING.r + 0.35 * (noise2(i * 3.1, 7) - 0.5)
  return { x: Math.cos(a) * r, z: Math.sin(a) * r }
}

/** Height of the snow at a spot of the geyser's frame, above the snow at the vent */
export const landAt = (x: number, z: number) => groundAt(SITE.x + x, SITE.z + z) - GROUND

/** Whether a spot is on the geyser's ground: inside its rope, with `berth` metres to spare. Animals that roam and grass that grows ask this, and keep off. */
export const atGeyser = (x: number, z: number, berth = 1.5) => Math.hypot(x - SITE.x, z - SITE.z) < RING.r + berth

/** Nobody walks into the scalding pool, or through a post; the rope is stepped over */
export const SOLIDS: Solid[] = [
  { x: SITE.x, z: SITE.z, r: POOL.r + 0.25 },
  ...Array.from({ length: RING.posts }, (_, i) => ({ x: SITE.x + postAt(i).x, z: SITE.z + postAt(i).z, r: 0.07 })),
]

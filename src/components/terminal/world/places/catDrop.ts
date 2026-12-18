/**
 * The farm cat coming down off a perch. It does not dive: it walks to the edge, sinks on its haunches and reaches
 * down the face with its fore paws while its hind paws are still up there, pushes off low, and falls with its body
 * swinging back towards level. The fore paws land first, the hind paws come down just behind them, and it ends
 * gathered. Pure numbers, counted from the moment it stands at the edge.
 */

export const DROP = {
  /** Metres a second it walks to the edge at, and how far short of the edge its middle stops */
  creep: 0.4,
  back: 0.2,
  /** Seconds it takes to reach down, how far its middle goes on out meanwhile, and how steeply nose down it then is, radians */
  reach: 0.42,
  out: 0.08,
  tip: 0.85,
  /** Nose down when the fore paws touch, radians, and fore paws to hind paws along the body, metres */
  fore: 0.4,
  body: 0.26,
  /** Seconds from the fore paws touching until the hind paws are down, and the ground it still covers in them, metres */
  settle: 0.16,
  short: 0.1,
  /** Legs stretched this much (0..1) while it reaches down */
  stretch: 0.35,
}

/** Where a cat coming down is: metres out from where it sat, hind paws above the ground it lands on, nose up (so: negative), legs stretched and gathered 0..1 */
export type Drop = { along: number; lift: number; pitch: number; air: number; crouch: number; done: boolean }

const FALLS = 9.81
const ease = (u: number) => {
  const t = Math.min(1, Math.max(0, u))
  return t * t * (3 - 2 * t)
}

/** Seconds from standing at the edge until all four paws are down, off a perch `high` metres up */
export function dropTime(high: number): number {
  const touch = DROP.body * Math.sin(DROP.fore)
  return DROP.reach + Math.sqrt((2 * Math.max(0, high - touch)) / FALLS) + DROP.settle
}

/**
 * `t` seconds after it stood at the edge, `edge` metres out from where it sat, on its way to the ground `high`
 * metres below and `far` metres out; `lands` is how gathered it ends (0..1).
 */
export function dropAt(t: number, high: number, edge: number, far: number, lands: number, out: Drop): Drop {
  const touch = DROP.body * Math.sin(DROP.fore)
  const fall = Math.sqrt((2 * Math.max(0, high - touch)) / FALLS)
  const off = edge + DROP.out
  out.done = false
  if (t < DROP.reach) {
    // Hind paws on the perch, fore paws going down its face
    const u = ease(t / DROP.reach)
    return Object.assign(out, { along: edge + DROP.out * u, lift: high, pitch: -DROP.tip * u, air: DROP.stretch * u, crouch: u })
  }
  const since = t - DROP.reach
  if (since < fall) {
    // Pushed off level: it falls as things fall, and swings from steep to nearly level on the way
    const k = since / fall
    const pitch = -(DROP.tip + (DROP.fore - DROP.tip) * ease(k))
    return Object.assign(out, { along: off + (far - DROP.short - off) * k, lift: high - (FALLS / 2) * since * since, pitch, air: Math.min(1, DROP.stretch + 4 * k), crouch: Math.max(0, 1 - 5 * k) })
  }
  // Fore paws down: the hind paws follow, and the legs take up the fall
  const v = Math.min(1, (since - fall) / DROP.settle)
  const left = (1 - v) * (1 - v)
  out.done = v >= 1
  return Object.assign(out, { along: far - DROP.short * left, lift: touch * left, pitch: -DROP.fore * left, air: 1 - v, crouch: lands * v })
}

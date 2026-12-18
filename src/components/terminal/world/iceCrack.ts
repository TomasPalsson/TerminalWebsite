/**
 * Where the lake's ice has cracked over the light frozen in under it: a mark for every crack (metres from the light
 * along the ground, and the world time it happened), and when it broke. Written by HiddenLights, drawn by IceCracks.
 */
export const MARKS = 3

export type IceMarks = { count: number; x: number[]; z: number[]; at: number[]; broke: number }
export const newMarks = (): IceMarks => ({ count: 0, x: [0, 0, 0], z: [0, 0, 0], at: [-1e4, -1e4, -1e4], broke: -1e4 })

/** The cracks over the one light under the ice */
export const iceMarks = newMarks()

/** How far from the light a crack starts at most, metres: the ice gives way between the blow and the light */
export const CRACK_FROM = 1.1

/**
 * Puts down crack number `count` (0-based) where the blow came from: towards `eye` from the light, no further than
 * `CRACK_FROM`, each turned a little from the last so they spread round it. `now` is the world's time.
 */
export function markCrack(marks: IceMarks, light: { x: number; z: number }, eye: { x: number; z: number }, now: number) {
  const n = marks.count
  if (n >= MARKS) return
  const dx = eye.x - light.x
  const dz = eye.z - light.z
  const far = Math.hypot(dx, dz)
  const turn = (n - 1) * 0.8
  const toward = far > 1e-3 ? Math.atan2(dz, dx) : 0
  const reach = Math.min(CRACK_FROM, far) * (n === 0 ? 1 : 0.75)
  marks.x[n] = Math.cos(toward + turn) * reach
  marks.z[n] = Math.sin(toward + turn) * reach
  marks.at[n] = now
  marks.count = n + 1
}

/** Every crack healed over: the hunt started again */
export function clearMarks(marks: IceMarks) {
  Object.assign(marks, newMarks())
}

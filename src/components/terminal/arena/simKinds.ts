import { heightAt } from './terrain'
import type { Enemy, Run } from './types'

/** Scratch velocity the steering helpers write, so moving an enemy allocates nothing */
export const V = { x: 0, z: 0 }
/** Which worm segment each worm follows (none for a head): per-enemy state that is not part of Enemy */
export const leaders = new WeakMap<Enemy, Enemy>()
/** run.t until which an enemy is slowed (ddos) */
export const slowedUntil = new WeakMap<Enemy, number>()

const SHOT_SPEED = 14
const SHOT_Y = 1.2
const FIRE_EVERY = 2.2
const KEEP_MIN = 12
const KEEP_MAX = 16

/** A worm head homes on the player with a sine weave; each segment chases the one ahead and eases off when close */
export function wormVelocity(e: Enemy, speed: number, px: number, pz: number) {
  const lead = leaders.get(e)
  const following = lead !== undefined && !lead.dead
  const dx = (following ? lead.x : px) - e.x
  const dz = (following ? lead.z : pz) - e.z
  const d = Math.hypot(dx, dz) || 1
  const s = following && d < 0.9 ? speed * 0.5 : speed
  const weave = following ? 0 : Math.sin(e.phase * 5) * 0.5 * speed
  V.x = (dx / d) * s + (dz / d) * weave
  V.z = (dz / d) * s - (dx / d) * weave
  e.yaw = Math.atan2(dx, dz)
}

/** Packet slinger: closes in beyond 16 m, backs off inside 12 m, circles in between, and fires on a jittered timer */
export function spammerVelocity(run: Run, e: Enemy, dt: number, speed: number, px: number, pz: number) {
  const dx = px - e.x
  const dz = pz - e.z
  const d = Math.hypot(dx, dz) || 1
  const ux = dx / d
  const uz = dz / d
  const radial = d > KEEP_MAX ? 1 : d < KEEP_MIN ? -1 : 0
  const side = (e.id % 2 ? 1 : -1) * (radial === 0 ? 1 : 0.5)
  V.x = (ux * radial + uz * side) * speed
  V.z = (uz * radial - ux * side) * speed
  e.modeT -= dt
  if (e.modeT > 0) return
  e.modeT = FIRE_EVERY * (0.8 + run.rng() * 0.4)
  run.shots.push({ id: run.nextId++, x: e.x, y: heightAt(e.x, e.z) + SHOT_Y, z: e.z, vx: ux * SHOT_SPEED, vz: uz * SHOT_SPEED, life: 4, dmg: 10 })
  run.events.push({ type: 'enemyShot', x: e.x, y: heightAt(e.x, e.z) + SHOT_Y, z: e.z })
}

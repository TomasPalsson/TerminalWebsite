import { hurtPlayer } from './simPlayer'
import { ARENA, type PlayerInput, type Run } from './types'

const REACH = 0.6

/** Flies the enemy packets; one that touches the player hurts. Dashing or grace time lets them pass through. */
export function stepShots(run: Run, dt: number, input: PlayerInput) {
  let safe = run.iframes > 0 || input.invulnerable
  let w = 0
  for (let i = 0; i < run.shots.length; i++) {
    const s = run.shots[i]
    s.life -= dt
    s.x += s.vx * dt
    s.z += s.vz * dt
    if (s.life <= 0 || s.x * s.x + s.z * s.z > ARENA.radius * ARENA.radius) continue
    if (!safe && Math.hypot(s.x - input.x, s.z - input.z) < REACH && Math.abs(input.y - s.y) < 1.4) {
      hurtPlayer(run, s.dmg)
      safe = true
      continue
    }
    run.shots[w++] = s
  }
  run.shots.length = w
}

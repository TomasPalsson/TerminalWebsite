import { useEffect } from 'react'
import * as THREE from 'three'

/**
 * Something a snowball can hit; `assist`: a throw that is nearly at it is helped on its way (a thumb aims badly);
 * `near` and `missed`: a ball that came within `near` metres and came down without hitting anything is told of
 */
export type Target = { at: THREE.Vector3; r: number; hit: (velocity: THREE.Vector3) => void; assist?: boolean; near?: number; missed?: () => void }

const targets = new Set<Target>()

/** Puts up a target for as long as the component is on stage. Pass a constant object; its `at` may move. */
export function useTarget(target: Target) {
  useEffect(() => {
    targets.add(target)
    return () => {
      targets.delete(target)
    }
  }, [target])
}

/** Tells whatever is at this point that it was hit */
export function hitTarget(at: THREE.Vector3, velocity: THREE.Vector3): boolean {
  for (const target of targets) {
    if (target.at.distanceToSquared(at) > target.r * target.r) continue
    target.hit(velocity)
    return true
  }
  return false
}

/** The target a ball in flight has come nearest to without hitting, among those that want to hear of a near miss */
export type Brush = { target: Target | null; d: number }
export const newBrush = (): Brush => ({ target: null, d: Infinity })

/** Notes how near a ball at `at` is to every target that wants to hear of a near miss */
export function brushPast(at: THREE.Vector3, brush: Brush) {
  for (const target of targets) {
    if (!target.near || !target.missed) continue
    const d = target.at.distanceTo(at)
    if (d < target.near && d < brush.d) [brush.target, brush.d] = [target, d]
  }
}

/** The ball came down without hitting anything: the target it nearly hit hears of it, and the brush is clean for the next throw */
export function landedWide(brush: Brush) {
  brush.target?.missed?.()
  clearBrush(brush)
}

export const clearBrush = (brush: Brush) => void Object.assign(brush, { target: null, d: Infinity })

/** Furthest off an assisted target may be, in metres */
const ASSIST_REACH = 30
const TO = new THREE.Vector3()

/**
 * The velocity at `speed` that carries a ball thrown from `from` onto `to` under `gravity`, by the low arc, written
 * to `out`; false when it cannot reach.
 */
export function lob(from: THREE.Vector3, to: THREE.Vector3, speed: number, gravity: number, out: THREE.Vector3): boolean {
  const dx = to.x - from.x
  const dz = to.z - from.z
  const d = Math.hypot(dx, dz)
  const h = to.y - from.y
  const v2 = speed * speed
  const room = v2 * v2 - gravity * (gravity * d * d + 2 * h * v2)
  if (d < 1e-3 || room < 0) return false
  const climb = Math.atan2(v2 - Math.sqrt(room), gravity * d)
  out.set((dx / d) * Math.cos(climb) * speed, Math.sin(climb) * speed, (dz / d) * Math.cos(climb) * speed)
  return true
}

/**
 * A throw along `dir` (a unit vector) from `from` that is within `cone` radians of an assisted target is sent onto
 * it: `out` becomes the velocity that hits it. True if one was found.
 */
export function assistAim(from: THREE.Vector3, dir: THREE.Vector3, speed: number, gravity: number, cone: number, out: THREE.Vector3): boolean {
  let best: Target | null = null
  let bestAngle = cone
  for (const target of targets) {
    if (!target.assist) continue
    TO.subVectors(target.at, from)
    const far = TO.length()
    if (far > ASSIST_REACH || far < 0.5) continue
    const angle = TO.angleTo(dir)
    if (angle < bestAngle) [best, bestAngle] = [target, angle]
  }
  return best !== null && lob(from, best.at, speed, gravity, out)
}

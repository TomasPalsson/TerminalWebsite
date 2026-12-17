import { useEffect } from 'react'
import * as THREE from 'three'

/** Something a snowball can hit */
export type Target = { at: THREE.Vector3; r: number; hit: (velocity: THREE.Vector3) => void }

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

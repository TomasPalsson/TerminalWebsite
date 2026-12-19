import { useEffect } from 'react'
import { groundAt } from './terrain'
import { huntRecord } from './huntRecord'
import { currentLights, layoutOf, type HiddenLight } from './lightHunt'

/** A light as a script sees it: where it waits (`y` absolute, before any bobbing) and how it is won */
type Seen = { id: string; challenge: HiddenLight['challenge']; x: number; y: number; z: number; hint: string }

const seen = (lights: HiddenLight[]): Seen[] =>
  lights.map(({ id, challenge, x, z, up, floor, hint }) => ({ id, challenge, x, z, y: (floor ?? groundAt(x, z)) + up, hint }))

/**
 * What the check scripts (`scripts/recheck/outside.mjs`) read of the hunt: which hunt this is, its seed, where its
 * lights wait and where any seed would hide them. Copies only, so nothing on the page can be changed through it.
 */
export type HuntPeek = { hunt: () => { hunt: number; seed: number | null }; lights: () => Seen[]; layoutOf: (seed: number | null) => Seen[] }

const PEEK: HuntPeek = {
  hunt: () => ({ hunt: huntRecord().hunt, seed: huntRecord().seed }),
  lights: () => seen(currentLights()),
  layoutOf: (seed) => seen(layoutOf(seed)),
}

/** Puts `window.__hunt` up while the world is out of doors, and takes it down after */
export function useHuntPeek() {
  useEffect(() => {
    const page = window as unknown as { __hunt?: HuntPeek }
    page.__hunt = PEEK
    return () => {
      delete page.__hunt
    }
  }, [])
}

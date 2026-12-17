import { useEffect } from 'react'
import * as THREE from 'three'
import { SEA_LEVEL, WORLD_RADIUS, groundAt, shoreAt } from './terrain'

/** Something solid to walk around: a circle, or a box turned by `turn` radians */
export type Solid = { x: number; z: number; r: number } | { x: number; z: number; w: number; d: number; turn?: number }

/** Boards to walk on above the ground: a box like the solid one, and how high its top is */
export type Deck = { x: number; z: number; w: number; d: number; turn?: number; top: number }

const solids = new Set<readonly Solid[]>()
const decks = new Set<readonly Deck[]>()

/** Makes things solid for as long as the component is on stage. Pass a constant list. */
export function useSolids(list: readonly Solid[]) {
  useEffect(() => {
    solids.add(list)
    return () => {
      solids.delete(list)
    }
  }, [list])
}

export function useDecks(list: readonly Deck[]) {
  useEffect(() => {
    decks.add(list)
    return () => {
      decks.delete(list)
    }
  }, [list])
}

/** A point in a box's own axes */
function toBox({ x, z, turn = 0 }: { x: number; z: number; turn?: number }, px: number, pz: number): [number, number] {
  const [c, s] = [Math.cos(turn), Math.sin(turn)]
  return [(px - x) * c - (pz - z) * s, (px - x) * s + (pz - z) * c]
}

function deckAt(x: number, z: number): number {
  let top = -Infinity
  decks.forEach((list) =>
    list.forEach((deck) => {
      const [u, v] = toBox(deck, x, z)
      if (Math.abs(u) < deck.w / 2 && Math.abs(v) < deck.d / 2) top = Math.max(top, deck.top)
    })
  )
  return top
}

/** What feet stand on here: the ground, or a deck over it */
export const floorAt = (x: number, z: number) => Math.max(groundAt(x, z), deckAt(x, z))

/** The walker's own width */
const BODY = 0.35

function pushOut(p: THREE.Vector3, solid: Solid) {
  if ('r' in solid) {
    const [dx, dz] = [p.x - solid.x, p.z - solid.z]
    const d = Math.hypot(dx, dz)
    const reach = solid.r + BODY
    if (d >= reach) return
    const k = d < 1e-4 ? 0 : reach / d
    p.x = solid.x + (k ? dx * k : reach)
    p.z = solid.z + (k ? dz * k : 0)
    return
  }
  const [u, v] = toBox(solid, p.x, p.z)
  const [ru, rv] = [solid.w / 2 + BODY - Math.abs(u), solid.d / 2 + BODY - Math.abs(v)]
  if (ru <= 0 || rv <= 0) return
  // Out through the nearest side
  const [du, dv] = ru < rv ? [Math.sign(u || 1) * ru, 0] : [0, Math.sign(v || 1) * rv]
  const [c, s] = [Math.cos(solid.turn ?? 0), Math.sin(solid.turn ?? 0)]
  p.x += du * c + dv * s
  p.z += -du * s + dv * c
}

/** Beyond this the hills turn to crags */
const WALKABLE = WORLD_RADIUS - 20

/** Wading deeper than this is too cold */
const WADE = 0.25

/** Keeps the walker on land, out of things, and in the world */
export function clampToWorld(p: THREE.Vector3, previous: THREE.Vector3) {
  solids.forEach((list) => list.forEach((solid) => pushOut(p, solid)))
  const edge = Math.hypot(p.x, p.z)
  if (edge > WALKABLE) {
    p.x *= WALKABLE / edge
    p.z *= WALKABLE / edge
  }
  if (floorAt(p.x, p.z) > SEA_LEVEL - WADE) return
  // Slides along the waterline rather than sticking to it
  if (floorAt(p.x, previous.z) > SEA_LEVEL - WADE) p.z = previous.z
  else if (floorAt(previous.x, p.z) > SEA_LEVEL - WADE) p.x = previous.x
  else p.set(previous.x, p.y, Math.max(previous.z, shoreAt(previous.x) - 4))
}

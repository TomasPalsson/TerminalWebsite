import { useEffect } from 'react'
import * as THREE from 'three'

/**
 * Lights outdoors. Every real light is paid for by every pixel, so there are only a few, and they are lent to
 * whichever lamps are nearest. A lamp is only a wish for light; something emissive must mark the spot.
 */
export type Lamp = {
  at: [number, number, number]
  color: string
  /** Candela, as for a three.js point light */
  intensity: number
  distance: number
  /** Multiplier asked for every frame: flicker, or 0 while off */
  level?: () => number
}

const lamps = new Set<Lamp>()

/** Lights a lamp for as long as the component is on stage. Pass a constant object. */
export function useLamp(lamp: Lamp) {
  useEffect(() => {
    lamps.add(lamp)
    return () => {
      lamps.delete(lamp)
    }
  }, [lamp])
}

const AT = new THREE.Vector3()

/** The `count` lamps that matter most from here: near, and bright for their distance */
export function nearestLamps(from: THREE.Vector3, count: number): Lamp[] {
  return [...lamps]
    .map((lamp) => ({ lamp, d: AT.set(...lamp.at).distanceTo(from) - lamp.distance }))
    .sort((a, b) => a.d - b.d)
    .slice(0, count)
    .map(({ lamp }) => lamp)
}

/** The brightest few over water, for its reflections */
export const allLamps = () => [...lamps]

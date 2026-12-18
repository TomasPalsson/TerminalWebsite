import { useRef, type RefObject } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import { SHADOWS_TO } from './creatures/sight'

/**
 * The moon's shadows are drawn in a square round the walker, but the square is a box that lies along the moonlight,
 * and whatever stands in the box is drawn into it: a wall sixty metres up-moon costs its triangles again for a shadow
 * nobody is near enough to see. So a thing throws one only while the walker is within the square's reach of it.
 * `reach` is how far from (x, z) the thing and its shadow go: its own half width, and 1.6 times its height; `tall`
 * is how high it stands, if it is lower than a house.
 */
export const shadowNear = (walker: { x: number; z: number }, x: number, z: number, reach: number, tall = Infinity): boolean =>
  Math.hypot(walker.x - x, walker.z - z) < Math.min(SHADOWS_TO, KNEE_HIGH + tall * PER_METRE) + reach

/**
 * The lower a thing, the nearer the walker must be for its shadow to be seen at all: a cairn's from twenty metres, a
 * man-high tripod's from thirty, a house's from as far as there are shadows.
 */
const KNEE_HIGH = 12
const PER_METRE = 8

/** A ref for something that is to throw the moon's shadow only while the walker is near enough to see it fall */
export function useNearShadow<T extends THREE.Object3D>(x: number, z: number, reach: number, tall = Infinity): RefObject<T | null> {
  const ref = useRef<T>(null)
  useFrame(({ camera }) => {
    if (ref.current) ref.current.castShadow = shadowNear(camera.position, x, z, reach, tall)
  })
  return ref
}

/** Things smaller than this from corner to corner (mugs, nails, pebbles, a coil of rope) throw no shadow worth its triangles */
export const TOO_SMALL = 0.4

const SIZE = new THREE.Vector3()
const cornersOf = (shape: THREE.BufferGeometry) => (shape.index ? shape.index.count : shape.attributes.position.count)

/**
 * A geometry merged from parts, as two views of the same corners: what is big enough to throw a shadow, and the small
 * things that are not. Drawn one after the other they are the merged geometry exactly, in one more draw call, and
 * only the first is drawn again into the moon's shadow. `parts` are what it was merged from, in order, each taking
 * as many corners as its shape has (as mergeParts, mergeDressed, mergeKinds and mergeFine all do); if they do not
 * add up, everything is left to throw its shadow.
 */
export function bySize(merged: THREE.BufferGeometry, parts: { shape: THREE.BufferGeometry }[], least = TOO_SMALL): { casting: THREE.BufferGeometry; small: THREE.BufferGeometry | null } {
  const total = merged.attributes.position.count
  if (merged.index || parts.reduce((n, part) => n + cornersOf(part.shape), 0) !== total) return { casting: merged, small: null }
  const order = new Uint32Array(total)
  const [big, little]: number[][] = [[], []]
  let base = 0
  parts.forEach(({ shape }) => {
    if (!shape.boundingBox) shape.computeBoundingBox()
    const into = (shape.boundingBox as THREE.Box3).getSize(SIZE).length() < least ? little : big
    const count = cornersOf(shape)
    for (let i = 0; i < count; i++) into.push(base + i)
    base += count
  })
  order.set(big)
  order.set(little, big.length)
  const index = new THREE.BufferAttribute(order, 1)
  const view = (start: number, count: number) => {
    const g = new THREE.BufferGeometry()
    Object.entries(merged.attributes).forEach(([name, attribute]) => g.setAttribute(name, attribute))
    g.setIndex(index)
    g.setDrawRange(start, count)
    g.boundingSphere = merged.boundingSphere
    g.boundingBox = merged.boundingBox
    return g
  }
  if (!merged.boundingSphere) merged.computeBoundingSphere()
  return { casting: view(0, big.length), small: little.length ? view(big.length, little.length) : null }
}

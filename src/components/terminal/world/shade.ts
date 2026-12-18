import { useEffect, useMemo, useRef, type RefObject } from 'react'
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
  Math.hypot(walker.x - x, walker.z - z) < shadowReach(reach, tall)

/**
 * The lower a thing, the nearer the walker must be for its shadow to be seen at all: a cairn's from twenty metres, a
 * man-high tripod's from thirty, a house's from as far as there are shadows.
 */
const KNEE_HIGH = 12
const PER_METRE = 8

/** How far off a thing still throws its shadow */
export const shadowReach = (reach: number, tall = Infinity): number => Math.min(SHADOWS_TO, KNEE_HIGH + tall * PER_METRE) + reach

/** Metres over which the shadow of a low thing thins out before it is let go, so that it is never seen to go */
export const THINS_OVER = 7

const THIN_VERTEX = /* glsl */ `
  #include <project_vertex>
  #ifdef USE_INSTANCING
    vShadeAt = (modelMatrix * instanceMatrix * vec4(transformed, 1.0)).xyz;
  #else
    vShadeAt = (modelMatrix * vec4(transformed, 1.0)).xyz;
  #endif
`
/** Holes in the shadow as it is drawn into the moon's map, more of them the further off: filtered, they are a paler shadow */
const THIN_FRAGMENT = /* glsl */ `
  float shadeKept = 1.0 - smoothstep(uShadeSpan.x, uShadeSpan.y, distance(vShadeAt.xz, uShadeEye.xz));
  if (fract(52.9829189 * fract(dot(floor(gl_FragCoord.xy), vec2(0.06711056, 0.00583715)))) >= shadeKept) discard;
  #include <clipping_planes_fragment>
`

/**
 * What a low thing is drawn into the moon's shadow map with: its shadow is whole near the walker and thins out over
 * the last `THINS_OVER` metres before `shadowNear` lets it go, instead of being there one step and gone the next.
 * `eye` is to be kept where the walker is (the map's own camera is the moon). For things that stand still and are
 * not bent by a shader of their own.
 */
export function thinningShadow(reach: number, tall: number): { depth: THREE.MeshDepthMaterial; eye: THREE.Vector3 } {
  const eye = new THREE.Vector3()
  const far = shadowReach(reach, tall)
  const depth = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking })
  depth.onBeforeCompile = (shader) => {
    shader.uniforms.uShadeEye = { value: eye }
    shader.uniforms.uShadeSpan = { value: new THREE.Vector2(far - THINS_OVER, far) }
    shader.vertexShader = `varying vec3 vShadeAt;\n${shader.vertexShader}`.replace('#include <project_vertex>', THIN_VERTEX)
    shader.fragmentShader = `uniform vec3 uShadeEye;\nuniform vec2 uShadeSpan;\nvarying vec3 vShadeAt;\n${shader.fragmentShader}`.replace('#include <clipping_planes_fragment>', THIN_FRAGMENT)
  }
  depth.customProgramCacheKey = () => 'thinning-shadow'
  return { depth, eye }
}

/**
 * A ref for something that is to throw the moon's shadow only while the walker is near enough to see it fall. A low
 * thing (`tall` given) that has no way of its own of being drawn into the shadow map is given the thinning one, so
 * its shadow fades out on the way to where it is let go.
 */
export function useNearShadow<T extends THREE.Object3D>(x: number, z: number, reach: number, tall = Infinity): RefObject<T | null> {
  const ref = useRef<T>(null)
  const thin = useMemo(() => (tall < Infinity ? thinningShadow(reach, tall) : null), [reach, tall])
  useEffect(() => () => thin?.depth.dispose(), [thin])
  useFrame(({ camera }) => {
    const thing = ref.current
    if (!thing) return
    thing.castShadow = shadowNear(camera.position, x, z, reach, tall)
    if (!thin) return
    thin.eye.copy(camera.position)
    if (!thing.customDepthMaterial && (thing as THREE.Object3D & { isMesh?: boolean }).isMesh) thing.customDepthMaterial = thin.depth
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

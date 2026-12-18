import * as THREE from 'three'
import { birdMaterial } from './birdsLook'

type Rgb = [number, number, number]

/**
 * The scanned owl that sits, in three colours: its speckled grey-brown back, its paler front, and the brown of the
 * bars across its feathers. The drawn owl that flies is white with black bars; it is brought to these.
 */
export const SCAN: { back: Rgb; front: Rgb; bar: Rgb } = { back: [0.35, 0.3, 0.25], front: [0.47, 0.47, 0.53], bar: [0.2, 0.16, 0.12] }
/** How much of the back's colour the specks take away where they fall */
const SPECK = 0.5

const vec3 = (c: Rgb) => `vec3(${c.map((v) => v.toFixed(3)).join(', ')})`

/** Blotches a few millimetres across, the same wherever the wings are: they are laid out on the drawing, not in the air */
const NOISE = /* glsl */ `
  float owlHash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
  float owlNoise(vec2 p) {
    vec2 i = floor(p);
    vec2 f = p - i;
    f = f * f * (3.0 - 2.0 * f);
    return mix(mix(owlHash(i), owlHash(i + vec2(1.0, 0.0)), f.x), mix(owlHash(i + vec2(0.0, 1.0)), owlHash(i + vec2(1.0, 1.0)), f.x), f.y);
  }
`

/** White becomes the scan's greys, darker and speckled on what was the bird's upper side; the black bars become brown */
const PLUMAGE = /* glsl */ `
  #include <map_fragment>
  float owlInk = 1.0 - smoothstep(0.2, 0.8, dot(diffuseColor.rgb, vec3(0.3, 0.6, 0.1)));
  float owlBack = smoothstep(-0.3, 0.5, vOwlUp);
  float owlSpeck = smoothstep(0.5, 0.68, owlNoise(vMapUv * 230.0) * 0.65 + owlNoise(vMapUv * 80.0) * 0.35);
  vec3 owlBase = mix(${vec3(SCAN.front)}, ${vec3(SCAN.back)}, owlBack) * (1.0 - ${SPECK.toFixed(2)} * owlBack * owlSpeck);
  diffuseColor.rgb = mix(owlBase, ${vec3(SCAN.bar)}, owlInk * 0.85);
`

/**
 * The flying owl's feathers in the sitting owl's colours, so that one bird does not turn into another when it opens
 * its wings. `up` is which way the model's own back faces before its bones move it: 'y' or 'z'.
 */
export function flyingCoat(from: THREE.Material, look: { rim: number; lift: number }, up: 'y' | 'z' = 'z'): THREE.MeshStandardMaterial {
  const { material } = birdMaterial(from, look)
  const lit = material.onBeforeCompile
  material.roughness = 0.92
  material.onBeforeCompile = (shader, renderer) => {
    lit.call(material, shader, renderer)
    shader.vertexShader = `varying float vOwlUp;\n${shader.vertexShader}`.replace('#include <beginnormal_vertex>', `#include <beginnormal_vertex>\n  vOwlUp = normal.${up};`)
    shader.fragmentShader = `varying float vOwlUp;\n${NOISE}\n${shader.fragmentShader}`.replace('#include <map_fragment>', PLUMAGE)
  }
  material.customProgramCacheKey = () => `owl-coat-${up}-${look.rim}-${look.lift}`
  return material
}

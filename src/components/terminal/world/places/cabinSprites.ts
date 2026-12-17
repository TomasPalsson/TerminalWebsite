import * as THREE from 'three'

/** Per-sprite data: how many numbers each one takes, and all of them */
export type SpriteData = Record<string, { size: number; data: Float32Array }>

/** A unit quad drawn `count` times, each with its own attributes; the shader turns it to face the camera */
export function spriteGeometry(count: number, attributes: SpriteData): THREE.InstancedBufferGeometry {
  const [g, quad] = [new THREE.InstancedBufferGeometry(), new THREE.PlaneGeometry(1, 1)]
  g.setIndex(quad.index)
  g.setAttribute('position', quad.attributes.position)
  g.setAttribute('uv', quad.attributes.uv)
  Object.entries(attributes).forEach(([name, { size, data }]) => g.setAttribute(name, new THREE.InstancedBufferAttribute(data, size)))
  g.instanceCount = count
  return g
}

/** Billboard corner in view space: put at the start of a vertex shader that has the sprite's centre in `centre` */
export const FACE_CAMERA = /* glsl */ `
  vec4 faceCamera(vec3 centre, vec2 corner, float size) {
    vec4 view = viewMatrix * vec4(centre, 1.0);
    view.xy += corner * size;
    return projectionMatrix * view;
  }
`

/** Hash and value noise shared by the shaders here */
export const NOISE = /* glsl */ `
  float hash21(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
  float vnoise(vec2 p) {
    vec2 i = floor(p), f = fract(p);
    f = f * f * (3.0 - 2.0 * f);
    return mix(mix(hash21(i), hash21(i + vec2(1.0, 0.0)), f.x), mix(hash21(i + vec2(0.0, 1.0)), hash21(i + vec2(1.0, 1.0)), f.x), f.y);
  }
`

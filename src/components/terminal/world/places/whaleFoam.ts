import * as THREE from 'three'
import { SEA_LEVEL } from '../terrain'
import { worldUniforms } from '../worldUniforms'
import { WATERS, fxClock } from './whaleSpray'

const RINGS = 28

/** Each ring knows where it began and when, so the picture is a function of the clock and nothing is rewritten while it spreads */
const FOAM_VERT = /* glsl */ `
  uniform float uNow;
  attribute vec4 aRing;
  attribute vec4 aPar;
  varying vec2 vP;
  varying float vAge;
  varying vec4 vPar;
  void main() {
    vAge = uNow - aRing.z;
    vPar = aPar;
    vP = position.xy * 1.25;
    float reach = aRing.w * 1.25;
    vec3 world = vec3(aRing.x + position.x * reach, ${(SEA_LEVEL + 0.06).toFixed(3)}, aRing.y - position.y * reach);
    gl_Position = projectionMatrix * viewMatrix * vec4(world, 1.0);
  }
`

/** A bright front running outwards over the water, breaking up as it goes; filled with foam when it is a splash */
const FOAM_FRAG = /* glsl */ `
  uniform vec3 uTint;
  varying vec2 vP;
  varying float vAge;
  varying vec4 vPar;
  void main() {
    if (vAge < 0.0) discard;
    float t = vAge / vPar.y;
    if (t > 1.0) discard;
    float r = length(vP);
    float front = 1.0 - exp(-vAge * vPar.w);
    float w = 0.035 + 0.1 * t;
    float ring = exp(-pow((r - front) / w, 2.0));
    float ang = atan(vP.y, vP.x);
    float lace = 0.55 + 0.45 * sin(ang * 13.0 + r * 24.0) * cos(ang * 7.0 - r * 11.0 + vAge * 0.8);
    float fill = vPar.z * smoothstep(front, front * 0.15, r) * (0.45 + 0.55 * lace) * (1.0 - t);
    float a = (ring * lace + fill * 0.7) * vPar.x * (1.0 - t) * (1.0 - t) * smoothstep(1.25, 1.0, r);
    vec3 col = vec3(0.66, 0.78, 0.86) * 0.62 + uTint * 0.22;
    gl_FragColor = vec4(col, clamp(a * 0.8, 0.0, 0.7));
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`

export type Foam = {
  mesh: THREE.Mesh
  /** A ring spreading from here, reaching `reach` metres; `fill` makes it a foam-covered patch rather than a ripple */
  ring: (x: number, z: number, reach: number, strength: number, delay?: number, fill?: number) => void
}

/** Foam and ripples on the sea, all in one draw call. `clock` is the seconds the rings are timed by: the whale's, unless another place brings its own. */
export function createFoam(clock: { value: number } = fxClock): Foam {
  const geometry = new THREE.InstancedBufferGeometry()
  const quad = new THREE.PlaneGeometry(2, 2)
  geometry.index = quad.index
  geometry.setAttribute('position', quad.attributes.position)
  const rings = new Float32Array(RINGS * 4)
  const par = new Float32Array(RINGS * 4)
  for (let i = 0; i < RINGS; i++) rings[i * 4 + 2] = -1e6
  const [ringAttr, parAttr] = [new THREE.InstancedBufferAttribute(rings, 4), new THREE.InstancedBufferAttribute(par, 4)]
  geometry.setAttribute('aRing', ringAttr)
  geometry.setAttribute('aPar', parAttr)
  geometry.instanceCount = RINGS
  const material = new THREE.ShaderMaterial({
    vertexShader: FOAM_VERT,
    fragmentShader: FOAM_FRAG,
    uniforms: { uNow: clock, uTint: worldUniforms.uAuroraTint },
    transparent: true,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -2,
  })
  geometry.boundingSphere = WATERS
  const mesh = new THREE.Mesh(geometry, material)
  mesh.renderOrder = 2
  mesh.raycast = () => null
  let next = 0
  const ring: Foam['ring'] = (x, z, reach, strength, delay = 0, fill = 0) => {
    const k = next * 4
    next = (next + 1) % RINGS
    rings.set([x, z, clock.value + delay, reach], k)
    // Bigger rings last longer and slow down
    par.set([strength, 4 + reach * 0.35, fill, 3.2 / (1 + reach * 0.12)], k)
    ringAttr.needsUpdate = true
    parAttr.needsUpdate = true
  }
  return { mesh, ring }
}

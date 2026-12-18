import * as THREE from 'three'
import { WIDE_NOISE } from '../skyShaders'
import { worldUniforms } from './worldUniforms'

/**
 * What a fallen light looks like, and nothing else in the world does: a heart with two arms of colour, green and
 * violet, turning slowly round it like a pinwheel, and folds of light standing over it in which the two colours
 * drift upwards in bands. The crystals of the ice cave glow, the lamps glow, the aurora glows; only a light turns.
 */

/** The two colours of a light (both are the aurora's own): green at the hem, violet at the tips */
export const LIGHT_GLSL = /* glsl */ `
  const vec3 LIGHT_GREEN = vec3(0.15, 1.0, 0.45);
  const vec3 LIGHT_VIOLET = vec3(0.72, 0.25, 1.0);

  /** The turning heart of a light at q (metres from its middle, on its own plane): its colour times its strength */
  vec3 pinwheel(vec2 q, float t) {
    float r = length(q);
    float a = atan(q.y, q.x);
    // Two arms that wind outwards and turn about once every four seconds
    float arm = sin(2.0 * a - r * 16.0 + t * 1.6);
    vec3 col = mix(LIGHT_GREEN, LIGHT_VIOLET, 0.5 + 0.5 * arm);
    float halo = exp(-r * 7.5) * (0.45 + 0.55 * arm * arm);
    float core = exp(-r * r * 260.0) * 2.2;
    return col * halo * 1.4 + vec3(0.75, 1.0, 0.85) * core;
  }
`

const VERT = /* glsl */ `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    // Turns about its upright axis only, like a curtain
    vec3 origin = (modelMatrix * vec4(0.0, 0.0, 0.0, 1.0)).xyz;
    vec3 to = normalize(vec3(cameraPosition.x - origin.x, 0.0, cameraPosition.z - origin.z));
    vec3 side = vec3(to.z, 0.0, -to.x);
    vec3 scale = vec3(length(modelMatrix[0].xyz), length(modelMatrix[1].xyz), 1.0);
    gl_Position = projectionMatrix * viewMatrix * vec4(origin + side * position.x * scale.x + vec3(0.0, position.y * scale.y, 0.0), 1.0);
  }
`

/** A scrap of aurora: the turning heart, and folds of light standing over it */
const FRAG = /* glsl */ `
  uniform float uTime;
  uniform float uSeed;
  uniform float uLevel;
  varying vec2 vUv;
  ${WIDE_NOISE}
  ${LIGHT_GLSL}
  void main() {
    vec2 p = vUv - vec2(0.5, 0.3);
    float t = uTime * 0.6 + uSeed * 11.0;
    // The sheet is 1.5 m by 2.4 m: the heart is measured in metres so it stays round
    vec3 heart = pinwheel(p * vec2(1.5, 2.4), uTime + uSeed * 7.0);
    float up = clamp(p.y / 0.66, 0.0, 1.0);
    float fold = p.x + (noise(vec2(p.y * 5.0 - t * 1.4, uSeed * 9.0)) - 0.5) * 0.34 * (0.25 + up);
    float curtain = exp(-fold * fold * mix(900.0, 130.0, up)) * smoothstep(-0.03, 0.04, p.y) * pow(1.0 - up, 1.5);
    float rays = 0.55 + 0.45 * noise(vec2(p.x * 40.0, t * 2.0));
    // Bands of the two colours climb the folds
    float band = 0.5 + 0.5 * sin(p.y * 22.0 - uTime * 2.2 + fold * 9.0);
    vec3 col = mix(LIGHT_GREEN, LIGHT_VIOLET, clamp(band * 0.8 + up * 0.4, 0.0, 1.0));
    vec3 light = heart + col * curtain * rays * 1.5;
    float edge = smoothstep(0.5, 0.3, abs(vUv.x - 0.5)) * smoothstep(1.0, 0.85, vUv.y) * smoothstep(0.0, 0.1, vUv.y);
    gl_FragColor = vec4(light * edge * uLevel, 1.0);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`

/** The plane a light is drawn on: its heart is where it stands, its foot 0.72 m below */
export const SHEET = new THREE.PlaneGeometry(1.5, 2.4).translate(0, 0.48, 0)

/** The material of one light; `seed` keeps no two alike */
export const wispMaterial = (seed: number) =>
  new THREE.ShaderMaterial({
    vertexShader: VERT,
    fragmentShader: FRAG,
    uniforms: { uTime: worldUniforms.uTime, uSeed: { value: seed }, uLevel: { value: 1 } },
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
  })

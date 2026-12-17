import * as THREE from 'three'
import { worldUniforms } from '../worldUniforms'

export const FLAG_W = 1.5
export const FLAG_H = 1.08

/** Hoisted along x from the pole; vertices are given their sway in the shader */
export const flagGeometry = () => new THREE.PlaneGeometry(FLAG_W, FLAG_H, 30, 12).translate(FLAG_W / 2, 0, 0)

const VERT = /* glsl */ `
  uniform float uTime;
  varying vec2 vUv;
  varying float vShade;
  void main() {
    vUv = uv;
    float k = position.x / ${FLAG_W.toFixed(2)};
    float wave = sin(position.x * 5.5 - uTime * 4.2 + position.y * 1.6) * 0.12 * k + sin(position.x * 11.0 - uTime * 7.0) * 0.025 * k;
    vShade = cos(position.x * 5.5 - uTime * 4.2 + position.y * 1.6) * k;
    vec3 p = position;
    p.z += wave;
    p.y += sin(uTime * 2.1 + position.x * 3.0) * 0.015 * k - k * k * 0.05;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
  }
`

/** The Icelandic flag in the proportions of its law: a red cross fimbriated white on blue, off-centre toward the hoist */
const FRAG = /* glsl */ `
  varying vec2 vUv;
  varying float vShade;
  void main() {
    vec2 u = vec2(vUv.x * 25.0, (1.0 - vUv.y) * 18.0);
    bool whiteV = u.x > 7.0 && u.x < 11.0;
    bool whiteH = u.y > 7.0 && u.y < 11.0;
    bool redV = u.x > 8.0 && u.x < 10.0;
    bool redH = u.y > 8.0 && u.y < 10.0;
    vec3 c = vec3(0.0, 0.16, 0.5);
    if (whiteV || whiteH) c = vec3(0.78, 0.8, 0.85);
    if (redV || redH) c = vec3(0.7, 0.04, 0.1);
    float shade = 0.55 + 0.25 * vShade;
    gl_FragColor = vec4(c * shade, 1.0);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`

export function flagMaterial(): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({ vertexShader: VERT, fragmentShader: FRAG, uniforms: { uTime: worldUniforms.uTime }, side: THREE.DoubleSide })
}

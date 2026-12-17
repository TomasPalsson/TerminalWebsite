import * as THREE from 'three'
import { worldUniforms } from '../worldUniforms'
import { fogUniforms } from './springWater'

const VERT = /* glsl */ `
  #include <fog_pars_vertex>
  attribute float aSeed;
  attribute float aH;
  uniform float uTime;
  varying float vH;
  void main() {
    vH = aH;
    // Each flame leans and stretches in its own time, the tip more than the foot
    float t = uTime * (5.0 + aSeed * 0.7) + aSeed * 11.0;
    vec3 p = position;
    p.x += (sin(t) * 0.0035 + sin(t * 2.3) * 0.0015) * aH * aH;
    p.z += cos(t * 0.8) * 0.003 * aH * aH;
    p.y += aH * 0.078 * (0.1 * sin(t * 1.7) * sin(t * 0.6));
    vec4 mvPosition = modelViewMatrix * vec4(p, 1.0);
    gl_Position = projectionMatrix * mvPosition;
    #include <fog_vertex>
  }
`

const FRAG = /* glsl */ `
  #include <fog_pars_fragment>
  varying float vH;
  void main() {
    // Hot white-yellow at the heart, orange at the tip; beyond 1 so it blooms
    gl_FragColor = vec4(mix(vec3(5.0, 4.2, 2.6), vec3(5.0, 2.0, 0.6), vH), 1.0);
    #include <fog_fragment>
  }
`

export const flameMaterial = () =>
  new THREE.ShaderMaterial({ vertexShader: VERT, fragmentShader: FRAG, uniforms: { uTime: worldUniforms.uTime, ...fogUniforms() }, fog: true, toneMapped: false })

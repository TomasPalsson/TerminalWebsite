import * as THREE from 'three'

const RING_COLOR = 'vec3(0.72, 0.9, 0.95)'

const BURST_FRAG = /* glsl */ `
  uniform float uAge;
  uniform float uPower;
  varying vec2 vUv;
  void main() {
    float d = length(vUv - 0.5) * 2.0;
    float front = uAge * 1.1;
    float ring = 0.0;
    for (int i = 0; i < 3; i++) {
      float r = front - float(i) * 0.16;
      ring += smoothstep(0.045, 0.0, abs(d - r)) * step(0.0, r);
    }
    float fade = (1.0 - smoothstep(0.0, 1.0, d)) * (1.0 - clamp(uAge, 0.0, 1.0));
    gl_FragColor = vec4(${RING_COLOR}, ring * fade * uPower);
  }
`
const BURST_VERT = /* glsl */ `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`

/** One plane of rings that spread from where the float sits; uAge and uPower are set from outside every frame */
export function makeBurstMaterial(): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({ vertexShader: BURST_VERT, fragmentShader: BURST_FRAG, uniforms: { uAge: { value: 1 }, uPower: { value: 0 } }, transparent: true, depthWrite: false })
}

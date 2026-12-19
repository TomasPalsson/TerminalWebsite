import * as THREE from 'three'

/**
 * The scanline column the dealer jacks in and out through: horizontal bands that crawl upward, fading at both ends.
 * `uA` (0..1) is how bright it is right now. Alpha stays low and no pow() is used, so stacking the two faces of the
 * cylinder never whites out.
 */
export function beamMaterial(color: string) {
  return new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
    uniforms: { uColor: { value: new THREE.Color(color) }, uTime: { value: 0 }, uA: { value: 0 } },
    vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: `varying vec2 vUv; uniform vec3 uColor; uniform float uTime; uniform float uA;
      void main() {
        float scan = step(0.5, fract(vUv.y * 36.0 - uTime * 2.5));
        float edge = sin(vUv.y * 3.14159);
        float tear = step(0.92, fract(sin(floor(vUv.y * 36.0 - uTime * 2.5) * 12.9898) * 43758.5453));
        gl_FragColor = vec4(uColor, uA * edge * (0.08 + 0.2 * scan + 0.25 * tear));
      }`,
  })
}

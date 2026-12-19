/** The doorway's surface: what the arena looks like from here, picked up at this pixel, with a faint shimmer at the edge */
export const WINDOW_VERT = /* glsl */ `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`

export const WINDOW_FRAG = /* glsl */ `
  uniform sampler2D uView;
  uniform vec2 uRes;
  uniform vec2 uSize;
  uniform float uTime;
  uniform vec3 uColor;
  varying vec2 vUv;
  void main() {
    // Metres to the nearest edge of the doorway
    vec2 m = min(vUv, 1.0 - vUv) * uSize;
    float edge = min(m.x, m.y);
    float near = 1.0 - smoothstep(0.0, 0.05, edge);
    vec2 wobble = near * 0.004 * vec2(sin(vUv.y * 40.0 + uTime * 3.0), cos(vUv.x * 40.0 - uTime * 2.0));
    vec3 col = texture2D(uView, gl_FragCoord.xy / uRes + wobble).rgb;
    col += uColor * near * near * (0.6 + 0.3 * sin(uTime * 4.0 + vUv.y * 12.0));
    gl_FragColor = vec4(col, 1.0);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`

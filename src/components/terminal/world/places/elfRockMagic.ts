import * as THREE from 'three'
import { worldUniforms } from '../worldUniforms'

/** Glow indices: 0 flames and bulbs, 1..9 windows, 10..14 mushroom caps */
export const GLOWS = 24
export const levels = new Float32Array(GLOWS).fill(1)

const fogUniforms = () => THREE.UniformsUtils.clone(THREE.UniformsLib.fog)

const GLOW_VERT = /* glsl */ `
  attribute vec4 aAxis;
  varying vec2 vUv; varying float vId; varying vec3 vCol; varying vec3 vObj;
  #include <fog_pars_vertex>
  void main() {
    vUv = uv; vId = aAxis.w; vCol = color; vObj = position;
    vec4 mvPosition = modelViewMatrix * vec4(position, 1.0);
    gl_Position = projectionMatrix * mvPosition;
    #include <fog_vertex>
  }
`

const GLOW_FRAG = /* glsl */ `
  uniform float uTime; uniform float uLevel[${GLOWS}];
  varying vec2 vUv; varying float vId; varying vec3 vCol; varying vec3 vObj;
  #include <fog_pars_fragment>
  float hash(vec3 p) { return fract(sin(dot(p, vec3(12.9898, 78.233, 37.719))) * 43758.5453); }
  vec3 windowColor(float id, float lvl) {
    vec2 p = vUv * 2.0 - 1.0;
    float r = length(p);
    vec3 col = mix(vec3(1.0, 0.8, 0.42), vec3(0.95, 0.4, 0.08), smoothstep(0.05, 1.0, r)) * (2.7 - r * 0.9);
    float cyc = fract(uTime / (11.0 + id * 1.9) + id * 0.37);
    float on = smoothstep(0.0, 0.04, cyc) * smoothstep(0.34, 0.3, cyc);
    float x = mix(-1.5, 1.5, cyc / 0.34);
    float body = smoothstep(0.36, 0.28, length((p - vec2(x, -0.2)) * vec2(1.0, 0.7)));
    float head = smoothstep(0.18, 0.13, length(p - vec2(x, 0.3)));
    col *= 1.0 - 0.92 * max(body, head) * on;
    col *= 0.93 + 0.07 * sin(uTime * 7.0 + id * 5.0) * sin(uTime * 3.1 + id);
    return col * lvl;
  }
  void main() {
    float lvl = uLevel[int(vId + 0.5)];
    vec3 col;
    if (vId < 0.5) {
      float ph = hash(floor(vObj * 50.0));
      col = vCol * (0.7 + 0.3 * sin(uTime * (1.3 + ph * 2.0) + ph * 40.0)) * 3.4;
    } else if (vId < 9.5) {
      col = windowColor(vId, lvl);
    } else {
      col = vCol * (0.9 + 0.5 * sin(uTime * 0.9 + vId * 2.0)) * (0.5 + lvl);
    }
    gl_FragColor = vec4(col, 1.0);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
    #include <fog_fragment>
  }
`

/** Windows, flames, bulbs and the caps of the glowing mushrooms: unlit, each dimmed by its own level */
export function glowMaterial() {
  return new THREE.ShaderMaterial({
    vertexShader: GLOW_VERT,
    fragmentShader: GLOW_FRAG,
    vertexColors: true,
    fog: true,
    uniforms: { ...fogUniforms(), uTime: worldUniforms.uTime, uLevel: { value: levels } },
  })
}

/** What the sprite shader needs from the outside, each frame */
export const spriteUniforms = {
  uCam: { value: new THREE.Vector3(0, 1.6, 6) },
  uStill: { value: 0 },
  uPath: { value: Array.from({ length: 5 }, () => new THREE.Vector3()) },
}

/** Where the meltwater runs, five points from the lip of the rock to the ice below the wheel */
export const setFlow = (points: [number, number, number][]) => points.forEach((p, i) => spriteUniforms.uPath.value[i].set(...p))

const SPRITE_VERT = /* glsl */ `
  attribute vec4 aInfo;
  uniform float uTime; uniform vec3 uCam; uniform float uStill; uniform vec3 uPath[5];
  uniform float uLevel[${GLOWS}];
  varying vec2 vCorner; varying vec3 vTint; varying float vAlpha; varying float vSoft;
  #include <fog_pars_vertex>
  vec3 along(float t) {
    float f = clamp(t, 0.0, 0.9999) * 4.0; int i = int(floor(f));
    return mix(uPath[i], uPath[i + 1], fract(f));
  }
  void main() {
    float kind = aInfo.x, s = aInfo.y, size = aInfo.w, t = uTime;
    vec3 p = position; vTint = vec3(1.0); vAlpha = 0.0; vSoft = 0.0;
    bool ground = false;
    if (kind < 0.5) {
      vec3 wander = p + vec3(sin(t * 0.31 + s * 17.0) * 0.9 + sin(t * 0.77 + s * 5.0) * 0.35, sin(t * 0.43 + s * 9.0) * 0.4, cos(t * 0.27 + s * 13.0) * 0.9 + cos(t * 0.61 + s * 3.0) * 0.3);
      float a = t * 0.35 * (0.5 + fract(s * 5.0)) + s * 6.283;
      vec3 near = uCam + vec3(cos(a), -0.25 + 0.35 * sin(t * 0.6 + s * 9.0), sin(a)) * vec3(0.6 + 0.8 * fract(s * 11.0), 1.0, 0.6 + 0.8 * fract(s * 11.0));
      p = mix(wander, near, smoothstep(0.0, 1.0, uStill) * step(fract(s * 13.0), 0.7));
      p.y = max(p.y, 0.08);
      float blink = pow(0.5 + 0.5 * sin(t * (1.1 + fract(s * 9.0)) + s * 50.0), 3.0);
      vTint = vec3(0.7, 1.0, 0.3) * (0.15 + blink * 1.6); vAlpha = 0.0;
    } else if (kind < 1.5) {
      float ph = fract(t * 0.07 * (0.8 + 0.4 * fract(s * 7.0)) + s);
      p += vec3(0.08 * ph + sin(t * 0.5 + s * 9.0 + ph * 4.0) * 0.05 * ph, ph * 1.0, cos(t * 0.4 + s * 7.0 + ph * 3.0) * 0.05 * ph);
      size *= 0.7 + ph * 3.4;
      vTint = mix(vec3(0.9, 0.55, 0.3), vec3(0.5, 0.58, 0.7), smoothstep(0.0, 0.3, ph));
      vAlpha = sin(ph * 3.1416) * 0.34; vSoft = 1.0;
    } else if (kind < 2.5) {
      ground = true;
      vTint = vec3(1.0, 0.66, 0.3) * 0.5 * uLevel[int(aInfo.z + 0.5)];
    } else if (kind < 3.5) {
      p = along(fract(t * 0.35 + s)) + vec3(sin(s * 40.0) * 0.004, 0.0, 0.0);
      vTint = vec3(0.6, 0.85, 1.0) * 1.6;
    } else if (kind < 4.5) {
      vTint = vec3(0.7, 0.9, 1.0) * 2.5 * pow(max(0.0, sin(t * (0.6 + fract(s * 7.0)) + s * 80.0)), 14.0);
    } else if (kind < 5.5) {
      float ph = fract(t * 0.06 + s);
      p += vec3(sin(t * 0.7 + s * 11.0) * 0.04, ph * 0.35, cos(t * 0.6 + s * 5.0) * 0.04);
      vTint = vec3(0.3, 0.6, 1.0) * (0.4 + 1.6 * uLevel[10 + int(aInfo.z + 0.5)]) * sin(ph * 3.1416);
    } else if (kind < 6.5) {
      vTint = vec3(1.0, 0.6, 0.25) * (0.45 + 0.15 * sin(t * 9.0 + s * 30.0) * sin(t * 4.3 + s * 11.0));
    } else if (kind < 7.5) {
      ground = true; vAlpha = 0.5; vSoft = 1.0; vTint = vec3(0.0);
    } else {
      vTint = vec3(0.2, 0.5, 1.0) * (0.25 + 0.5 * uLevel[10 + int(aInfo.z + 0.5)]);
    }
    vec4 mvPosition = modelViewMatrix * vec4(p, 1.0);
    vCorner = uv;
    if (!ground) mvPosition.xy += uv * size;
    gl_Position = projectionMatrix * mvPosition;
    #include <fog_vertex>
  }
`

const SPRITE_FRAG = /* glsl */ `
  varying vec2 vCorner; varying vec3 vTint; varying float vAlpha; varying float vSoft;
  #include <fog_pars_fragment>
  void main() {
    float r = length(vCorner);
    float fall = mix(exp(-r * r * 5.0) * smoothstep(1.0, 0.8, r), smoothstep(1.0, 0.0, r), vSoft);
    float fog = 1.0;
    #ifdef USE_FOG
      fog = 1.0 - smoothstep(fogNear, fogFar, vFogDepth);
    #endif
    vec3 rgb = vTint * fall * fog;
    float a = vAlpha * fall * fog;
    gl_FragColor = vec4(rgb * mix(1.0, a, step(0.001, vAlpha)), a);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`

/** Fireflies, smoke, light pools, meltwater, frost glints, spores and lantern halos: one draw call, premultiplied so some add and some cover */
export function spriteMaterial() {
  return new THREE.ShaderMaterial({
    vertexShader: SPRITE_VERT,
    fragmentShader: SPRITE_FRAG,
    fog: true,
    transparent: true,
    depthWrite: false,
    blending: THREE.CustomBlending,
    blendSrc: THREE.OneFactor,
    blendDst: THREE.OneMinusSrcAlphaFactor,
    uniforms: { ...fogUniforms(), uTime: worldUniforms.uTime, uLevel: { value: levels }, ...spriteUniforms },
  })
}

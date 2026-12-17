import * as THREE from 'three'
import { worldUniforms } from '../worldUniforms'
import { LINE_SECONDS, MAX_GROUPS } from './starHillSky'

/** What the three sky materials share: written once a frame by the layer */
export const makeSkyUniforms = (atlas: THREE.Texture) => ({
  uTime: worldUniforms.uTime,
  /** Seconds since the stars began to join */
  uDraw: { value: 0 },
  /** 0 hidden, 1 showing, eased */
  uFade: { value: 0 },
  uPx: { value: 1 },
  uLine: { value: LINE_SECONDS },
  uLevel: { value: new Float32Array(MAX_GROUPS + 1).fill(0) },
  uAtlas: { value: atlas },
})

const HEAD = /* glsl */ `
  uniform float uTime, uDraw, uFade, uPx, uLine;
  uniform float uLevel[${MAX_GROUPS + 1}];
  attribute float aGroup;
  float levelOf(float g) { return uLevel[int(g + 0.5)]; }
`

const STAR_VERT = /* glsl */ `
  ${HEAD}
  attribute float aSize, aPhase, aDelay, aKind;
  varying float vAlpha;
  varying float vHot;
  varying float vTint;
  void main() {
    float level = levelOf(aGroup);
    float age = uDraw - aDelay;
    float lit = smoothstep(0.0, 0.5, age) * uFade;
    float twinkle = 0.86 + 0.14 * sin(uTime * (1.3 + aPhase * 0.25) + aPhase * 5.0);
    float pop = 1.0 + 0.7 * exp(-max(age, 0.0) * 3.5) * step(0.0, age) * uFade;
    float size = aSize;
    float alpha;
    if (aKind < 0.5) {
      alpha = mix(0.3, 0.5 + 0.5 * level, lit);
      size *= mix(0.7, 0.95 + 0.55 * level, lit) * pop;
    } else if (aKind < 1.5) {
      alpha = 0.16 + 0.5 * lit * (0.3 + 0.7 * level);
    } else {
      alpha = clamp(aSize / 8.0, 0.0, 1.0);
    }
    vAlpha = alpha * twinkle;
    vHot = aKind < 0.5 ? 0.4 + 0.6 * level * lit : 0.0;
    vTint = fract(aPhase * 3.1);
    vec4 mv = modelViewMatrix * vec4(position, 1.0);
    gl_Position = projectionMatrix * mv;
    gl_PointSize = min(size * uPx, 64.0);
  }
`

const STAR_FRAG = /* glsl */ `
  varying float vAlpha;
  varying float vHot;
  varying float vTint;
  void main() {
    vec2 d = gl_PointCoord - 0.5;
    float r = length(d) * 2.0;
    float core = exp(-r * r * 16.0);
    float halo = exp(-r * r * 3.0) * 0.55;
    float spike = (exp(-abs(d.x) * 90.0) * exp(-abs(d.y) * 5.0) + exp(-abs(d.y) * 90.0) * exp(-abs(d.x) * 5.0)) * vHot;
    vec3 colour = mix(vec3(0.62, 0.8, 1.0), vec3(1.0, 0.93, 0.8), vTint * 0.6);
    float light = (core + halo + spike) * vAlpha;
    gl_FragColor = vec4(colour * light * 1.6, 1.0);
  }
`

const LINE_VERT = /* glsl */ `
  ${HEAD}
  attribute float aT, aDelay;
  varying float vT;
  varying float vProgress;
  varying float vLevel;
  void main() {
    vT = aT;
    vProgress = clamp((uDraw - aDelay) / uLine, 0.0, 1.0);
    vLevel = levelOf(aGroup) * uFade;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`

const LINE_FRAG = /* glsl */ `
  uniform float uTime;
  varying float vT;
  varying float vProgress;
  varying float vLevel;
  void main() {
    if (vT > vProgress) discard;
    float head = smoothstep(0.3, 0.0, vProgress - vT) * step(vProgress, 0.995);
    float shimmer = 0.84 + 0.16 * sin(vT * 24.0 - uTime * 1.6);
    float alpha = (0.1 + 0.5 * vLevel) * shimmer + head * 0.9 * min(1.0, vLevel * 2.0);
    gl_FragColor = vec4(vec3(0.6, 0.78, 1.0) * alpha, 1.0);
  }
`

const LABEL_VERT = /* glsl */ `
  ${HEAD}
  attribute float aKind, aDelay;
  varying vec2 vUv;
  varying float vAlpha;
  varying float vKind;
  void main() {
    float level = levelOf(aGroup);
    float reveal = smoothstep(0.0, 0.9, uDraw - aDelay) * uFade;
    // Names stay faintly legible on the dim ones; the skills only on the one looked at
    vAlpha = reveal * (aKind < 1.5 ? mix(0.4, 1.0, level) : smoothstep(0.55, 1.0, level));
    vKind = aKind;
    vUv = uv;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`

const LABEL_FRAG = /* glsl */ `
  uniform sampler2D uAtlas;
  varying vec2 vUv;
  varying float vAlpha;
  varying float vKind;
  void main() {
    float ink = texture2D(uAtlas, vUv).a;
    // The site's green for names; pale blue for the rest
    vec3 colour = vKind < 0.5 ? vec3(0.2, 0.95, 0.5) : (vKind < 1.5 ? vec3(0.5, 0.65, 0.85) : vec3(0.74, 0.86, 1.0));
    gl_FragColor = vec4(colour * ink * vAlpha, 1.0);
  }
`

const base = {
  transparent: true,
  depthWrite: false,
  depthTest: true,
  blending: THREE.AdditiveBlending,
  toneMapped: false,
  fog: false,
} as const

type Uniforms = ReturnType<typeof makeSkyUniforms>

export const starMaterial = (uniforms: Uniforms) => new THREE.ShaderMaterial({ ...base, uniforms, vertexShader: STAR_VERT, fragmentShader: STAR_FRAG })
export const lineMaterial = (uniforms: Uniforms) => new THREE.ShaderMaterial({ ...base, uniforms, vertexShader: LINE_VERT, fragmentShader: LINE_FRAG })
export const labelMaterial = (uniforms: Uniforms) =>
  new THREE.ShaderMaterial({ ...base, uniforms, vertexShader: LABEL_VERT, fragmentShader: LABEL_FRAG })

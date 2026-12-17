import * as THREE from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { worldUniforms } from '../worldUniforms'
import { BEAM_LENGTH, TILT, WIDE } from './lighthouseBehaviour'
import { LAMP_Y, YAW } from './lighthouseLayout'
import { glassGeometry } from './lighthouseTower'

/** What a vertex of the volume mesh belongs to: it has to be one mesh, a transparent mesh costs two draws here */
const BEAM = 0
const GLASS = 1
const HALO = 2

const tagged = (g: THREE.BufferGeometry, core: number, kind: number): THREE.BufferGeometry => {
  const n = g.attributes.position.count
  g.setAttribute('aCore', new THREE.BufferAttribute(new Float32Array(n).fill(core), 1))
  g.setAttribute('aKind', new THREE.BufferAttribute(new Float32Array(n).fill(kind), 1))
  return g
}

/** One cone from the lamp, axis along +x and tipped down, `core` marking the narrow bright one */
function cone(half: number, core: number, turn: number): THREE.BufferGeometry {
  const g = new THREE.CylinderGeometry(Math.tan(half) * BEAM_LENGTH, 0.08, BEAM_LENGTH, 24, 4, true)
  g.rotateZ(-Math.PI / 2).translate(BEAM_LENGTH / 2, 0, 0).rotateZ(TILT).rotateY(turn)
  return tagged(g, core, BEAM)
}

/**
 * Everything that glows and does not solidly block: two beams back to back (each a wide soft cone round a
 * narrow hot one), the lantern's panes and a glare quad, all about the lamp. The beams are turned in the shader.
 */
export const volumeGeometry = () =>
  mergeGeometries([
    cone(WIDE, 0, 0),
    cone(WIDE * 0.34, 1, 0),
    cone(WIDE, 0, Math.PI),
    cone(WIDE * 0.34, 1, Math.PI),
    tagged(glassGeometry().rotateY(YAW).translate(0, -LAMP_Y, 0), 0, GLASS),
    tagged(new THREE.PlaneGeometry(1, 1), 0, HALO),
  ])

const VERT = /* glsl */ `
  attribute float aCore;
  attribute float aKind;
  uniform float uAngle;
  uniform float uSize;
  varying vec3 vLocal;
  varying vec3 vWorld;
  varying vec3 vNormal;
  varying vec2 vUv;
  varying float vCore;
  varying float vKind;
  void main() {
    vLocal = position;
    vCore = aCore;
    vKind = aKind;
    vUv = uv;
    if (aKind > 1.5) {
      // The glare always faces the viewer
      vec4 centre = viewMatrix * modelMatrix * vec4(0.0, 0.0, 0.0, 1.0);
      vWorld = vec3(0.0);
      vNormal = vec3(0.0, 0.0, 1.0);
      gl_Position = projectionMatrix * (centre + vec4(position.xy * uSize, 0.0, 0.0));
      return;
    }
    vec3 p = position;
    vec3 n = normal;
    if (aKind < 0.5) {
      // Turning about the vertical axis the way a group's rotation.y does, with no matrix sent per frame
      float c = cos(uAngle);
      float s = sin(uAngle);
      mat3 turn = mat3(c, 0.0, -s, 0.0, 1.0, 0.0, s, 0.0, c);
      p = turn * p;
      n = turn * n;
    }
    vec4 w = modelMatrix * vec4(p, 1.0);
    vWorld = w.xyz;
    vNormal = normalize(mat3(modelMatrix) * n);
    gl_Position = projectionMatrix * viewMatrix * w;
  }
`

const FRAG = /* glsl */ `
  uniform float uTime;
  uniform float uLevel;
  uniform float uLength;
  uniform float uGlare;
  uniform float uGlow;
  varying vec3 vLocal;
  varying vec3 vWorld;
  varying vec3 vNormal;
  varying vec2 vUv;
  varying float vCore;
  varying float vKind;

  float hash(vec3 p) {
    p = fract(p * 0.1031);
    p += dot(p, p.zyx + 31.32);
    return fract((p.x + p.y) * p.z);
  }
  float vnoise(vec3 p) {
    vec3 i = floor(p);
    vec3 f = fract(p);
    f = f * f * (3.0 - 2.0 * f);
    float a = mix(mix(hash(i), hash(i + vec3(1, 0, 0)), f.x), mix(hash(i + vec3(0, 1, 0)), hash(i + vec3(1, 1, 0)), f.x), f.y);
    float b = mix(mix(hash(i + vec3(0, 0, 1)), hash(i + vec3(1, 0, 1)), f.x), mix(hash(i + vec3(0, 1, 1)), hash(i + vec3(1, 1, 1)), f.x), f.y);
    return mix(a, b, f.z);
  }

  vec3 beam() {
    float t = clamp(length(vLocal) / uLength, 0.0, 1.0);
    vec3 toEye = cameraPosition - vWorld;
    float dist = length(toEye);
    // Thick through the middle, gone at grazing angles: that is what makes it a volume and not a cone
    float facing = abs(dot(normalize(vNormal), toEye / dist));
    float body = pow(facing, 1.7);
    float along = pow(1.0 - t, 1.5) * smoothstep(0.0, 0.015, t);
    float hot = 1.0 + 5.0 * exp(-t * 16.0);
    // Snow drifting down through it: flakes as big as the viewing distance lets them be
    float size = 0.3 + dist * 0.016;
    vec3 p = vWorld / size;
    float fall = uTime * 0.9 / size;
    float flakes = smoothstep(0.78, 0.97, vnoise(vec3(p.x + uTime * 0.2 / size, p.y + fall, p.z) * 5.0));
    flakes += 0.8 * smoothstep(0.8, 0.97, vnoise(vec3(p.x * 1.7, p.y * 1.7 + fall * 1.4, p.z * 1.7 - uTime * 0.15 / size) * 7.0));
    float haze = 0.55 + 0.45 * vnoise(vWorld * 0.06 + vec3(0.0, -uTime * 0.12, 0.0));
    float core = mix(1.0, 3.2, vCore);
    float strength = body * along * min(hot, 4.0) * (0.075 * haze + 0.17 * flakes) * core;
    strength *= smoothstep(0.8, 9.0, dist) * uLevel;
    vec3 tint = mix(vec3(1.0, 0.86, 0.6), vec3(0.78, 0.9, 1.0), smoothstep(0.0, 0.5, t));
    return tint * strength;
  }

  // Panes catch a cold sheen at a slant and the lamp warms them from inside; flat per pane, as glass is
  vec3 glass() {
    vec3 facet = normalize(cross(dFdx(vWorld), dFdy(vWorld)));
    float facing = abs(dot(facet, normalize(cameraPosition - vWorld)));
    float sheen = 0.02 + 0.14 * pow(1.0 - facing, 3.0);
    return vec3(0.55, 0.72, 0.95) * sheen + vec3(1.0, 0.8, 0.5) * uGlow * 0.05 * (0.4 + 0.6 * facing);
  }

  vec3 halo() {
    vec2 q = (vUv - 0.5) * 2.0;
    float d = length(q);
    float glare = exp(-d * d * 14.0) * 1.4 + exp(-d * 3.4) * 0.22;
    float bars = exp(-abs(q.y) * 38.0) * exp(-abs(q.x) * 2.6) + exp(-abs(q.x) * 38.0) * exp(-abs(q.y) * 2.6) * 0.5;
    return vec3(1.0, 0.82, 0.55) * (glare + bars * 0.6) * smoothstep(1.0, 0.7, d) * uGlare;
  }

  void main() {
    vec3 c = vKind > 1.5 ? halo() : vKind > 0.5 ? glass() : beam();
    gl_FragColor = vec4(c, 1.0);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`

/** Additive, depth-tested so hills and the tower cut it, never writing depth so the snow shows through */
export function volumeMaterial(): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    vertexShader: VERT,
    fragmentShader: FRAG,
    uniforms: {
      uTime: worldUniforms.uTime,
      uLevel: { value: 1 },
      uLength: { value: BEAM_LENGTH },
      uAngle: { value: 0 },
      uSize: { value: 6 },
      uGlare: { value: 1 },
      uGlow: { value: 1 },
    },
    transparent: true,
    depthWrite: false,
    forceSinglePass: true,
    side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending,
  })
}

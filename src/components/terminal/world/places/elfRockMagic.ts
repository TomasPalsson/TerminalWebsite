import * as THREE from 'three'
import { worldUniforms } from '../worldUniforms'

/** Glow indices: 0 flames and bulbs, 1..9 windows, 10..14 mushroom caps */
export const GLOWS = 24
export const levels = new Float32Array(GLOWS).fill(1)

const fogUniforms = () => THREE.UniformsUtils.clone(THREE.UniformsLib.fog)

const GLOW_VERT = /* glsl */ `
  attribute vec4 aAxis;
  varying vec2 vUv; varying float vId; varying vec3 vCol; varying vec3 vObj; varying vec2 vSlide;
  #include <fog_pars_vertex>
  void main() {
    vUv = uv; vId = aAxis.w; vCol = color; vObj = position;
    // How far what lies behind a pane slides as you walk past it: the eye's place across and up, over its distance out
    vec3 eye = (inverse(modelMatrix) * vec4(cameraPosition, 1.0)).xyz - position;
    vec3 across = normalize(cross(vec3(0.0, 1.0, 0.0), normal) + vec3(1e-4, 0.0, 0.0));
    vSlide = vec2(dot(eye, across), eye.y) / max(dot(eye, normal), 0.15);
    vec4 mvPosition = modelViewMatrix * vec4(position, 1.0);
    gl_Position = projectionMatrix * mvPosition;
    #include <fog_vertex>
  }
`

/**
 * A room no bigger than a teacup behind each round pane, painted in light: a far wall with a shelf and a hearth that
 * slide behind the glass as you walk past, somebody crossing now and then, and frost grown in from the rim.
 */
const ROOM = /* glsl */ `
  float box2(vec2 p, vec2 middle, vec2 half_) {
    vec2 d = abs(p - middle) - half_;
    return 1.0 - smoothstep(0.0, 0.04, max(d.x, d.y));
  }
  vec3 windowColor(float id, float lvl) {
    vec2 p = vUv * 2.0 - 1.0;
    float r = length(p);
    vec2 slide = clamp(vSlide, -1.5, 1.5);
    vec2 q = p + slide * 0.55 + vec2(sin(id * 5.0) * 0.3, 0.0);
    vec2 fireAt = vec2(0.45 * sin(id * 3.0), -0.55);
    vec2 hearth = q - fireAt;
    vec3 wall = mix(vec3(0.9, 0.52, 0.17), vec3(0.6, 0.22, 0.05), smoothstep(-0.6, 0.9, q.y)) * (0.5 + 1.2 * exp(-dot(hearth, hearth) * 1.6));
    // Boards under a rail, a shelf of jars, a hearth with its fire, a table and the candle on it
    wall *= 1.0 - 0.22 * step(q.y, -0.25) * step(0.8, fract(q.x * 4.0));
    float things = box2(q, vec2(-0.2, 0.42), vec2(0.75, 0.035)) + box2(q, vec2(-0.25, 0.58), vec2(0.5, 0.12)) * step(0.3, fract(q.x * 5.0 + id));
    things += box2(q, fireAt + vec2(0.0, 0.1), vec2(0.42, 0.36)) * (1.0 - box2(q, fireAt, vec2(0.26, 0.22)));
    vec2 near = p + slide * 0.3;
    things += box2(near, vec2(-0.5 * sin(id * 3.0), -0.95), vec2(0.55, 0.22));
    wall *= 1.0 - 0.82 * min(things, 1.0);
    float fire = 0.75 + 0.25 * sin(uTime * 9.0 + id * 4.0) * sin(uTime * 5.3 + id);
    wall += vec3(1.6, 0.7, 0.16) * exp(-dot(hearth * vec2(1.6, 1.2), hearth * vec2(1.6, 1.2)) * 9.0) * fire;
    vec2 candle = near - vec2(-0.5 * sin(id * 3.0), -0.55);
    wall += vec3(1.5, 1.2, 0.7) * exp(-dot(candle, candle) * 60.0) * (0.85 + 0.15 * sin(uTime * 13.0 + id * 9.0));
    // Somebody crossing the room
    float cyc = fract(uTime / (11.0 + id * 1.9) + id * 0.37);
    float on = smoothstep(0.0, 0.04, cyc) * smoothstep(0.34, 0.3, cyc);
    float x = mix(-1.9, 1.9, cyc / 0.34);
    float body = smoothstep(0.36, 0.28, length((near - vec2(x, -0.2)) * vec2(1.0, 0.7)));
    float head = smoothstep(0.18, 0.13, length(near - vec2(x, 0.3)));
    float hat = smoothstep(0.03, 0.0, abs(near.x - x) - (0.62 - near.y) * 0.5) * step(0.38, near.y) * step(near.y, 0.62);
    wall *= 1.0 - 0.93 * max(max(body, head), hat) * on;
    // Frost in from the rim, thickest at the foot of the pane
    float grain = sin(p.x * 23.0 + sin(p.y * 17.0 + id) * 2.0) * sin(p.y * 19.0 + sin(p.x * 13.0) * 2.0);
    float frost = smoothstep(0.62, 1.0, r + grain * 0.12 - p.y * 0.14);
    vec3 col = mix(wall, vec3(0.75, 0.42, 0.17) * (0.75 + 0.25 * grain), frost * 0.7);
    col *= 0.94 + 0.06 * sin(uTime * 7.0 + id * 5.0) * sin(uTime * 3.1 + id);
    return col * lvl;
  }
`

const GLOW_FRAG = /* glsl */ `
  uniform float uTime; uniform float uLevel[${GLOWS}];
  varying vec2 vUv; varying float vId; varying vec3 vCol; varying vec3 vObj; varying vec2 vSlide;
  #include <fog_pars_fragment>
  float hash(vec3 p) { return fract(sin(dot(p, vec3(12.9898, 78.233, 37.719))) * 43758.5453); }
  ${ROOM}
  void main() {
    float lvl = uLevel[int(vId + 0.5)];
    vec3 col;
    if (vId < 0.5) {
      float ph = hash(floor(vObj * 50.0));
      col = vCol * (0.7 + 0.3 * sin(uTime * (1.3 + ph * 2.0) + ph * 40.0)) * 3.4;
    } else if (vId < 9.5) {
      // A pane is white; whatever else a window lights (its reveal, the crack under a door) has a colour of its own, brightest by the glass
      col = vCol.b > 0.9 ? windowColor(vId, lvl) : vCol * lvl * (0.12 + 1.5 * vUv.y * vUv.y);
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
    } else if (kind < 8.5) {
      vTint = vec3(0.2, 0.5, 1.0) * (0.25 + 0.5 * uLevel[10 + int(aInfo.z + 0.5)]);
    } else {
      // Trodden snow: it only takes light away, a little bluer than it was
      ground = true; vAlpha = aInfo.z; vSoft = 1.0; vTint = vec3(0.02, 0.04, 0.08);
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

/** Fireflies, smoke, light pools, meltwater, frost glints, spores, lantern halos and trodden snow: one draw call, premultiplied so some add and some cover */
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

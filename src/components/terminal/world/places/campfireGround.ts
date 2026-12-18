import * as THREE from 'three'
import { worldUniforms } from '../worldUniforms'
import { FINISH, FOG_PARS, FOG_VERT, NOISE, fireUniforms, glowing } from './campfireShaders'

/** How far the patch and its glow reach; the land is level out to about 4.8 */
export const GROUND_RADIUS = 5

/** A disc lying on the snow, in its own coordinates round the fire */
export const groundGeometry = () => new THREE.CircleGeometry(GROUND_RADIUS, 72).rotateX(-Math.PI / 2)

const VERT = /* glsl */ `
  varying vec2 vL;
  #include <fog_pars_vertex>
  void main() {
    vL = position.xz;
    vec4 mv = modelViewMatrix * vec4(position, 1.0);
    gl_Position = projectionMatrix * mv;
    ${FOG_VERT}
  }
`

const FRAG = /* glsl */ `
  uniform float uTime;
  uniform float uHeat;
  uniform vec3 uAuroraTint;
  uniform sampler2D uBurnt;
  varying vec2 vL;
  ${NOISE}
  ${FOG_PARS}
  void main() {
    float d = length(vL);
    vec2 dir = vL / max(d, 1e-3);
    // Trodden bare where people sit: wider toward the logs on the south side
    float reach = 1.95 + 0.9 * fbm(dir * 1.6 + 4.0) + 0.75 * smoothstep(-0.2, 0.9, dir.y);
    float edge = d + 0.35 * (fbm(vL * 2.4) - 0.5);
    float bare = 1.0 - smoothstep(reach - 0.8, reach, edge);
    float slush = smoothstep(0.35, 0.95, 1.0 - bare);
    float grain = fbm(vL * 6.0);
    // Photographed burnt ground: charred twigs, cinders and scorched earth, twice over so its repeat does not show
    vec3 burnt = mix(texture2D(uBurnt, vL * 0.62).rgb, texture2D(uBurnt, vec2(vL.y, -vL.x) * 0.27 + 0.4).rgb, 0.35);
    vec3 mud = burnt * burnt * 0.9 * (0.6 + 0.8 * grain);
    vec3 ash = (vec3(0.012) + burnt * 0.12) * (0.5 + 0.9 * fbm(vL * 9.0));
    vec3 col = mix(mud, ash, 1.0 - smoothstep(0.7, 1.35, d));
    // Wet, half-frozen slush at the edge where snow melted and set again
    vec3 ice = vec3(0.42, 0.5, 0.58) * (0.5 + 0.5 * fbm(vL * 4.0 + 9.0));
    col = mix(col, ice, slush * 0.8);
    // Boot hollows and drag marks darker than the rest
    col *= 1.0 - 0.45 * smoothstep(0.56, 0.7, vnoise(vL * 3.1 + 2.0)) * bare;
    // The fire's light, and a few specks of ash still alight
    float lit = uHeat / (1.0 + d * d * 0.9);
    col += col * vec3(2.6, 0.9, 0.2) * lit;
    // Puddles that froze over and still hold a little of the sky
    float puddle = smoothstep(0.6, 0.76, fbm(vL * 1.7 + 21.0)) * bare;
    col = mix(col, vec3(0.03, 0.07, 0.07) + uAuroraTint * 0.12, puddle * 0.7);
    // Round soft specks, not square cells
    vec2 cell = floor(vL * 22.0);
    float speck = step(0.985, hash21(cell)) * smoothstep(0.3, 0.05, length(fract(vL * 22.0) - 0.5)) * (1.0 - smoothstep(0.4, 1.5, d));
    col += vec3(1.8, 0.5, 0.08) * speck * (0.5 + 0.5 * sin(uTime * 2.0 + hash21(cell) * 30.0));
    float alpha = bare * 0.94;
    // Warm light on the snow round about, laid on top of whatever is there
    float pool = pow(max(0.0, 1.0 - d / ${GROUND_RADIUS.toFixed(1)}), 2.6);
    vec3 glow = vec3(1.0, 0.42, 0.12) * pool * uHeat * 0.17;
    float fog = fogAmount();
    gl_FragColor = vec4(col * alpha * (1.0 - fog) + glow * (1.0 - fog), alpha * (1.0 - fog));
    ${FINISH}
  }
`

/** Trodden earth and slush with the fire's glow on the snow around it, premultiplied so one pass does both */
export const groundMaterial = (burnt: THREE.Texture) => {
  const material = glowing({
    vertexShader: VERT,
    fragmentShader: FRAG,
    blend: 'normal',
    uniforms: { uHeat: fireUniforms.uHeat, uAuroraTint: worldUniforms.uAuroraTint, uBurnt: { value: burnt } },
  })
  material.premultipliedAlpha = true
  material.polygonOffset = true
  material.polygonOffsetFactor = -2
  material.polygonOffsetUnits = -2
  return material
}

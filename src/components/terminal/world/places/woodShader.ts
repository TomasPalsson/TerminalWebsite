import * as THREE from 'three'
import { worldUniforms } from '../worldUniforms'

export type SwayOptions = {
  /** The needle atlas for boughs, if this thing has any */
  needles?: THREE.Texture

  /** Height of the model the sway is scaled by */
  height: number
  /** Metres the top moves, in the model's own size */
  amp: number
  /** Metres the tips of boughs and twigs move */
  flutter: number
  /** Whether snow can be shaken off (needs `aSnow` on the geometry and `aLoad` on the instances) */
  shake: boolean
  key: string
}

const VERTEX_PARS = /* glsl */ `
  uniform float uTime;
  uniform float uHeight;
  uniform float uAmp;
  uniform float uFlutter;
  attribute vec2 aLoad;
  attribute vec4 aSnow;
  varying vec3 vObj;
  varying float vCard;
`

/** The snow slides in to the middle of its bough as `gone` rises; at 1 nothing is left but a line */
const SHAKE = /* glsl */ `
  #ifdef SHAKE
  if (aSnow.w > 0.5) transformed = mix(transformed, aSnow.xyz, aLoad.y);
  float rock = aLoad.x;
  if (rock > 0.0005) {
    float k = rock * (0.25 + hh);
    transformed.x += sin(uTime * 23.0 + position.y * 1.3) * 0.11 * k;
    transformed.z += cos(uTime * 19.0 + position.y * 1.7) * 0.09 * k;
    transformed.y += sin(uTime * 29.0 + rr * 4.0) * 0.05 * rock * rr;
  }
  #endif
`

/** Fine grain that the geometry is too coarse for: needle texture on the green, powder on the snow, grain on the bark */
const DETAIL_PARS = /* glsl */ `
  uniform vec3 uAuroraTint;
  varying vec3 vObj;
  varying float vCard;
  float cell(vec3 p) { return fract(sin(dot(floor(p), vec3(12.9898, 78.233, 37.719))) * 43758.5453); }
  float grain(vec3 p) {
    vec3 f = fract(p);
    f = f * f * (3.0 - 2.0 * f);
    vec3 i = floor(p);
    float a = mix(mix(cell(i), cell(i + vec3(1, 0, 0)), f.x), mix(cell(i + vec3(0, 1, 0)), cell(i + vec3(1, 1, 0)), f.x), f.y);
    float b = mix(mix(cell(i + vec3(0, 0, 1)), cell(i + vec3(1, 0, 1)), f.x), mix(cell(i + vec3(0, 1, 1)), cell(i + vec3(1, 1, 1)), f.x), f.y);
    return mix(a, b, f.z);
  }
`

const DETAIL = /* glsl */ `
  float away = length(vViewPosition);
  float solid = 1.0 - vCard;
  float snowy = solid * smoothstep(0.35, 0.7, vColor.r);
  float near = smoothstep(24.0, 5.0, away);
  float soft = grain(vObj * 14.0) * 0.7 + grain(vObj * 33.0) * 0.3;
  float crack = grain(vObj * vec3(34.0, 3.5, 34.0)) * 0.7 + grain(vObj * vec3(90.0, 9.0, 90.0)) * 0.3;
  float h = mix(crack, soft, snowy);
  diffuseColor.rgb *= mix(1.0, mix(0.8 + 0.4 * crack, 0.97 + 0.06 * soft, snowy), solid);
  float strength = mix(0.010, 0.035, snowy) * near * solid;
  vec3 dpdx = dFdx(-vViewPosition);
  vec3 dpdy = dFdy(-vViewPosition);
  vec3 r1 = cross(dpdy, normal);
  vec3 r2 = cross(normal, dpdx);
  float det = dot(dpdx, r1);
  vec3 grad = sign(det) * (dFdx(h) * r1 + dFdy(h) * r2) * strength;
  vec3 bent = abs(det) * normal - grad;
  if (dot(bent, bent) > 1e-14) normal = normalize(bent);
`

const SWAY = /* glsl */ `
  #ifdef USE_INSTANCING
    vec3 treeAt = vec3(instanceMatrix[3].x, 0.0, instanceMatrix[3].z);
  #else
    vec3 treeAt = vec3(0.0);
  #endif
  vObj = position;
  vCard = step(uv.x, 0.99);
  float ph = treeAt.x * 0.37 + treeAt.z * 0.23;
  float hh = clamp(position.y / uHeight, 0.0, 1.0);
  float rr = length(position.xz);
  // A breath of wind that crosses the wood, so neighbours do not move as one
  float gust = 0.6 + 0.4 * sin(uTime * 0.23 + treeAt.x * 0.045 - treeAt.z * 0.03);
  float lean = (sin(uTime * 0.55 + ph) * 0.7 + sin(uTime * 1.31 + ph * 1.7) * 0.3) * gust;
  ${SHAKE}
  transformed.x += lean * uAmp * hh * hh;
  transformed.z += sin(uTime * 0.47 + ph * 1.3) * gust * uAmp * 0.6 * hh * hh;
  transformed.y += sin(uTime * 0.9 + ph + rr * 2.1 + position.y) * uFlutter * rr * 0.4;
  transformed.xz += vec2(sin(uTime * 1.1 + position.y * 3.0 + ph), cos(uTime * 0.93 + position.y * 2.3 + ph)) * uFlutter * rr * gust;
`

/** Bark, needles and snow all in one vertex-coloured skin that sways, and can have its snow knocked off */
export function swayMaterial({ height, amp, flutter, shake, key, needles }: SwayOptions): THREE.MeshStandardMaterial {
  const material = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.86, side: THREE.DoubleSide })
  if (needles) {
    material.map = needles
    material.alphaTest = 0.5
    material.alphaToCoverage = true
  }
  if (shake) material.defines = { ...material.defines, SHAKE: '' }
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, {
      uTime: worldUniforms.uTime,
      uAuroraTint: worldUniforms.uAuroraTint,
      uHeight: { value: height },
      uAmp: { value: amp },
      uFlutter: { value: flutter },
    })
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', `#include <common>\n${VERTEX_PARS}`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>\n${SWAY}`)
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>\n${DETAIL_PARS}`)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>\n${DETAIL}`)
      // Snow and needles are lit by the whole sky, not only the moon: a cool fill, and the aurora's glow on the snow
      .replace(
        '#include <emissivemap_fragment>',
        `#include <emissivemap_fragment>
        totalEmissiveRadiance += vec3(0.016, 0.022, 0.034) * (1.0 - snowy) + vec3(0.004, 0.012, 0.010) * vCard;
        totalEmissiveRadiance += diffuseColor.rgb * snowy * (vec3(0.075, 0.095, 0.14) + uAuroraTint * 0.07) + diffuseColor.rgb * vCard * vec3(0.07, 0.12, 0.09) + diffuseColor.rgb * (solid - snowy) * vec3(0.09, 0.1, 0.13);`
      )
  }
  material.customProgramCacheKey = () => `wood-${key}-${shake ? 1 : 0}`
  return material
}

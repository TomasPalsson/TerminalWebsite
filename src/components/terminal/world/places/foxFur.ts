import * as THREE from 'three'
import { worldUniforms } from '../worldUniforms'
import { RIG_HEAD, type FoxUniforms } from './foxRig'

/** Metres of coat on the body, before the hair length of each part is applied */
const COAT = 0.021

const NOISE = /* glsl */ `
  float hash31(vec3 p) { p = fract(p * vec3(0.1031, 0.1030, 0.0973)); p += dot(p, p.yxz + 33.33); return fract((p.x + p.y) * p.z); }
  float noise3(vec3 p) {
    vec3 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
    vec2 e = vec2(0.0, 1.0);
    return mix(mix(mix(hash31(i), hash31(i + e.yxx), f.x), mix(hash31(i + e.xyx), hash31(i + e.yyx), f.x), f.y),
               mix(mix(hash31(i + e.xxy), hash31(i + e.yxy), f.x), mix(hash31(i + e.xyy), hash31(i + e.yyy), f.x), f.y), f.z);
  }
`

/** Shells: the same skin drawn again, each copy a little further out and with more of it cut away */
const FUR_VERTEX = /* glsl */ `
  vShell = max(0.0, 1.0 - float(gl_InstanceID) / max(1.0, uShells - 1.0));
  rig(position, normal);
  vec3 objectNormal = gN;
`

const FUR_BODY = /* glsl */ `
  vRest = position;
  vBody = aBody;
  float hair = ${COAT.toFixed(4)} * aBody.w;
  float tip = vShell * vShell * hair;
  vec3 transformed = gP + gN * vShell * hair;
  // Pulled down by its own weight, combed back when running, ruffled by the breeze
  transformed.y -= tip * 0.4;
  transformed.z -= tip * uFlow * 1.1;
  transformed.x += sin(uTime * 1.9 + rest_phase(position)) * 0.0022 * vShell * aBody.w;
  transformed.y += sin(uTime * 1.4 + rest_phase(position) * 1.7) * 0.0012 * vShell * aBody.w;
`

const FRAGMENT_HEAD = /* glsl */ `
  uniform vec3 uAuroraTint;
  varying vec3 vRest;
  varying vec4 vBody;
  varying float vShell;
  ${NOISE}
`

/** The model's own colours, cut into strands: each shell keeps fewer and thinner hairs than the one below */
const FRAGMENT_BODY = /* glsl */ `
  #include <map_fragment>
  // Warped so the strands never line up in rows
  vec3 strand = vRest * 340.0 + sin(vRest.yzx * 210.0 + 2.1 * sin(vRest.zxy * 130.0));
  strand = strand * mat3(0.79, -0.47, 0.39, 0.60, 0.70, -0.38, -0.10, 0.54, 0.84);
  vec3 cell = floor(strand);
  float length_ = 0.5 + 0.5 * hash31(cell);
  float clump = noise3(vRest * 110.0);
  float off = length(fract(strand) - 0.5);
  if (vShell > 0.001 && (vBody.w < 0.02 || vShell > length_ * (0.6 + clump * 0.55) || off > mix(0.95, 0.28, vShell))) discard;
  // Deep in the coat it is dim, the tips catch the light; a winter coat is whiter than the model was painted
  float lit = mix(0.8, 1.14, pow(max(vShell, 0.0), 0.7));
  float furry = smoothstep(0.0, 0.12, vBody.w);
  vec3 winter = mix(diffuseColor.rgb, vec3(0.94, 0.96, 1.0) * (0.5 + 0.5 * dot(diffuseColor.rgb, vec3(0.333))), 0.5 * furry);
  diffuseColor.rgb = winter * mix(1.0, lit * (0.9 + 0.2 * hash31(cell + 7.0)), furry);
`

/** Light leaking through the tips where the fur turns from the viewer, and the aurora's colour on the white */
const FRAGMENT_RIM = /* glsl */ `
  #include <lights_fragment_end>
  float rim = pow(1.0 - clamp(dot(normal, normalize(vViewPosition)), 0.0, 1.0), 2.2) * vShell;
  reflectedLight.directDiffuse *= 1.0 + rim * 0.8;
  // Snow throws the moon's light back up at whatever faces down
  vec3 up = inverseTransformDirection(normal, viewMatrix);
  reflectedLight.indirectDiffuse += diffuseColor.rgb * (rim * 0.12 + uAuroraTint * 0.08 * (0.35 + 0.65 * vShell) + vec3(0.07, 0.1, 0.16) * (0.55 - 0.45 * up.y));
`

/** Wears the rig: the same posing in every pass */
function wear(material: THREE.Material, uniforms: FoxUniforms, edit: (shader: THREE.WebGLProgramParametersWithUniforms) => void, key: string) {
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, uniforms, { uTime: worldUniforms.uTime, uAuroraTint: worldUniforms.uAuroraTint })
    shader.vertexShader = shader.vertexShader.replace('#include <common>', `#include <common>\n${RIG_HEAD}`)
    edit(shader)
  }
  material.customProgramCacheKey = () => key
}

/** The coat: the model's own colours under shells of fur */
export function furMaterial(uniforms: FoxUniforms, map: THREE.Texture | null): THREE.MeshStandardMaterial {
  const material = new THREE.MeshStandardMaterial({ map, roughness: 0.96, envMapIntensity: 0.5, side: THREE.DoubleSide })
  wear(
    material,
    uniforms,
    (shader) => {
      shader.vertexShader = shader.vertexShader
        .replace('#include <common>', `#include <common>\n uniform float uShells, uFlow; varying vec3 vRest; varying vec4 vBody; varying float vShell;\n float rest_phase(vec3 p) { return p.z * 9.0 + p.y * 6.0 + p.x * 4.0; }`)
        .replace('#include <beginnormal_vertex>', FUR_VERTEX)
        .replace('#include <begin_vertex>', FUR_BODY)
      shader.fragmentShader = shader.fragmentShader
        .replace('#include <common>', `#include <common>\n${FRAGMENT_HEAD}`)
        .replace('#include <map_fragment>', FRAGMENT_BODY)
        .replace('#include <lights_fragment_end>', FRAGMENT_RIM)
    },
    'fox-fur'
  )
  return material
}

/** The eyes: smooth, dark and wet, posed like the fur */
export function detailMaterial(uniforms: FoxUniforms): THREE.MeshStandardMaterial {
  const material = new THREE.MeshStandardMaterial({ color: '#0a0908', roughness: 0.12, metalness: 0.1 })
  wear(
    material,
    uniforms,
    (shader) => {
      shader.vertexShader = shader.vertexShader
        .replace('#include <beginnormal_vertex>', 'rig(position, normal);\n vec3 objectNormal = gN;')
        .replace('#include <begin_vertex>', 'vec3 transformed = gP;')
    },
    'fox-detail'
  )
  return material
}

/** What the moon sees of the fox: the bare skin, posed */
export function shadowMaterial(uniforms: FoxUniforms): THREE.MeshDepthMaterial {
  const material = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking })
  wear(material, uniforms, (shader) => (shader.vertexShader = shader.vertexShader.replace('#include <begin_vertex>', 'rig(position, normal);\n vec3 transformed = gP;')), 'fox-shadow')
  return material
}

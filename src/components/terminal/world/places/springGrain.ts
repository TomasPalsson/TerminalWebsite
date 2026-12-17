import * as THREE from 'three'

const NOISE = /* glsl */ `
  float h3(vec3 p) {
    p = fract(p * 0.3183099 + 0.1);
    p *= 17.0;
    return fract(p.x * p.y * p.z * (p.x + p.y + p.z));
  }
  float vn(vec3 x) {
    vec3 i = floor(x);
    vec3 f = fract(x);
    f = f * f * (3.0 - 2.0 * f);
    return mix(
      mix(mix(h3(i), h3(i + vec3(1, 0, 0)), f.x), mix(h3(i + vec3(0, 1, 0)), h3(i + vec3(1, 1, 0)), f.x), f.y),
      mix(mix(h3(i + vec3(0, 0, 1)), h3(i + vec3(1, 0, 1)), f.x), mix(h3(i + vec3(0, 1, 1)), h3(i + vec3(1, 1, 1)), f.x), f.y),
      f.z
    );
  }
`

type Grain = {
  /** Spread of the brightness from blotch to blotch: 0 flat … 1 mottled */
  mottle: number
  /** How much the surface is roughened by speckle, in normal terms */
  bump: number
  /** Roughness in the shiny spots and the dry ones */
  roughness: [number, number]
}

/**
 * Vertex-coloured standard material that breaks up flat colour: patches, flecks and a fine bump from noise in the
 * object's own space, so stone looks like stone and snow is not a painted shape.
 */
export function grainMaterial({ mottle, bump, roughness }: Grain): THREE.MeshStandardMaterial {
  const material = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: roughness[1] })
  material.onBeforeCompile = (shader) => {
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vObj;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvObj = position;')
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>\nvarying vec3 vObj;\n${NOISE}`)
      .replace(
        '#include <color_fragment>',
        /* glsl */ `#include <color_fragment>
        float blotch = vn(vObj * 6.0) * 0.6 + vn(vObj * 19.0) * 0.4;
        diffuseColor.rgb *= 1.0 - ${mottle.toFixed(2)} * 0.5 + ${mottle.toFixed(2)} * blotch;
        diffuseColor.rgb += vec3(0.02, 0.025, 0.03) * step(0.86, vn(vObj * 45.0)) * ${(mottle * 1.5).toFixed(2)};`
      )
      .replace(
        '#include <roughnessmap_fragment>',
        `#include <roughnessmap_fragment>
        roughnessFactor = mix(${roughness[0].toFixed(2)}, ${roughness[1].toFixed(2)}, smoothstep(0.3, 0.7, blotch));`
      )
      .replace(
        '#include <normal_fragment_maps>',
        /* glsl */ `#include <normal_fragment_maps>
        vec3 fine = vec3(vn(vObj * 38.0), vn(vObj * 38.0 + 7.0), vn(vObj * 38.0 + 13.0)) - 0.5;
        normal = normalize(normal + ${bump.toFixed(2)} * (mat3(viewMatrix) * fine));`
      )
  }
  return material
}

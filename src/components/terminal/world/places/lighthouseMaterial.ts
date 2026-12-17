import * as THREE from 'three'

const GRIME = /* glsl */ `
  float h2(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
  float n2(vec2 p) {
    vec2 i = floor(p);
    vec2 f = fract(p);
    f = f * f * (3.0 - 2.0 * f);
    return mix(mix(h2(i), h2(i + vec2(1.0, 0.0)), f.x), mix(h2(i + vec2(0.0, 1.0)), h2(i + vec2(1.0, 1.0)), f.x), f.y);
  }
`

/** Paint streaked by rain running down it and worn thin in patches, stone and wood speckled */
const WEAR = /* glsl */ `
  {
    float a = atan(vObj.x, vObj.z);
    float streak = n2(vec2(a * 5.0, vObj.y * 0.45)) * n2(vec2(a * 13.0, vObj.y * 0.2 + 3.0));
    float worn = n2(vec2(a * 4.0 + vObj.y * 0.3, vObj.y * 1.6));
    float painted = step(0.5, vSelf) * step(vSelf, 1.5);
    float fine = n2(vObj.xz * 7.0 + vObj.y * 6.0);
    diffuseColor.rgb *= (1.0 - painted * (0.3 * smoothstep(0.08, 0.6, streak) + 0.1 * smoothstep(0.5, 0.9, worn))) * (0.86 + 0.28 * fine);
    // Cast concrete: the lines of the formwork boards, the tie holes between them, chipped arrises, rust under the gallery
    float tower = painted * step(length(vObj.xz), 2.5) * step(0.9, vObj.y);
    float course = abs(fract(vObj.y / 1.15) - 0.5) * 2.0;
    float u = a / 0.7854;
    vec2 cell = vec2((fract(u * 2.0) - 0.5) * 0.73, (fract(vObj.y / 1.15 + 0.5) - 0.5) * 1.15);
    float tie = 1.0 - smoothstep(0.03, 0.055, length(cell));
    float edge = smoothstep(0.4, 0.5, abs(fract(u + 0.5) - 0.5));
    float chip = edge * step(0.58, n2(vec2(a * 40.0, vObj.y * 5.0)));
    float rust = smoothstep(10.4, 12.3, vObj.y) * step(vObj.y, 12.7) * smoothstep(0.5, 0.85, n2(vec2(a * 18.0, vObj.y * 0.22)));
    diffuseColor.rgb *= 1.0 - tower * (0.2 * smoothstep(0.97, 1.0, course) + 0.45 * tie);
    diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.42, 0.42, 0.4), tower * chip * 0.8);
    diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(0.78, 0.5, 0.32), tower * rust * 0.8);
  }
`

/**
 * The tower's paint, lit as stone is, plus a little light of its own where the geometry says (`aSelf`): the
 * moon alone would leave an orange tower brown, and it has to read from the cabin.
 */
export function selfLit(bump: THREE.Texture): THREE.MeshStandardMaterial {
  const material = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.85, bumpMap: bump, bumpScale: 0.25 })
  material.onBeforeCompile = (shader) => {
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nattribute float aSelf;\nvarying float vSelf;\nvarying vec3 vObj;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvSelf = aSelf;\nvObj = position;')
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying float vSelf;\nvarying vec3 vObj;\n' + GRIME)
      .replace('#include <color_fragment>', '#include <color_fragment>\n' + WEAR)
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += diffuseColor.rgb * vSelf * 0.22;')
  }
  return material
}

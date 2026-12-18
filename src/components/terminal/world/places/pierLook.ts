import * as THREE from 'three'

/** Patches a metre or a hand wide, the same from every side: where frost lies, where the wet stands */
const PATCHES = /* glsl */ `
  float pierHash(vec2 p) {
    return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453);
  }
  float pierPatch(vec2 p) {
    vec2 i = floor(p), f = fract(p);
    f = f * f * (3.0 - 2.0 * f);
    return mix(mix(pierHash(i), pierHash(i + vec2(1.0, 0.0)), f.x), mix(pierHash(i + vec2(0.0, 1.0)), pierHash(i + vec2(1.0, 1.0)), f.x), f.y);
  }
  /** Three sizes of patch, each turned against the last so that no edge follows the grid they are made on */
  float pierCloud(vec2 p) {
    const mat2 turn = mat2(0.8, -0.6, 0.6, 0.8);
    float sum = pierPatch(p) * 0.5;
    p = turn * p * 2.1 + 7.3;
    sum += pierPatch(p) * 0.3;
    p = turn * p * 2.3 + 3.1;
    return sum + pierPatch(p) * 0.2;
  }
`

/** The planks' photograph is kept around middle grey, which this brings back to 1 once the card has read it as a colour */
const GREY = 4.6

/** The photograph gives boards their grain, nails and stains; snow keeps none of it */
const GRAIN = /* glsl */ `
  #ifdef USE_MAP
    float pierSnow = smoothstep(0.34, 0.6, min(vColor.r, min(vColor.g, vColor.b)));
    diffuseColor.rgb *= mix(clamp(texture2D(map, vMapUv).rgb * ${GREY.toFixed(1)}, 0.25, 2.2), vec3(1.0), pierSnow);
  #endif
`

/** Where meltwater stands the wood is dark and shines under the lanterns; between the puddles frost greys it */
const WEATHER = /* glsl */ `
  #ifdef USE_MAP
  {
    vec3 here = cameraPosition + (vec4(-vViewPosition, 0.0) * viewMatrix).xyz;
    float level = smoothstep(0.5, 0.9, inverseTransformDirection(normal, viewMatrix).y);
    float wet = smoothstep(0.47, 0.62, pierCloud(here.xz * 1.1)) * (1.0 - pierSnow);
    float frost = smoothstep(0.4, 0.7, pierCloud(here.xz * 2.9 + 11.0)) * (1.0 - wet) * (1.0 - pierSnow);
    diffuseColor.rgb *= 1.0 - 0.42 * wet;
    roughnessFactor = mix(roughnessFactor, 0.26, wet * (0.35 + 0.65 * level));
    diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.5, 0.57, 0.66), frost * (0.12 + 0.3 * level));
  }
  #endif
  #include <lights_physical_fragment>
`

/**
 * Where the card cannot tell how the surface runs across the pixel (it reads no change in position from one pixel to
 * the next), three's bump turns the normal into something that is not a number, and bloom spreads that over the pier
 * as a white fog: the unbumped normal is used there instead.
 */
const SAFE_BUMP = /* glsl */ `
  #include <normal_fragment_maps>
  if (any(isnan(normal)) || any(isinf(normal))) normal = nonPerturbedNormal;
`

/**
 * A material for the pier's own woodwork, which is coloured vertex by vertex: the photographed planks are laid over
 * it wherever it is not snow, and it is wet in patches. `bump` is how deep the grain is cut.
 */
export function boardMaterial(planks: THREE.Texture, relief: THREE.Texture, bump: number): THREE.MeshStandardMaterial {
  const material = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.78, map: planks, bumpMap: relief, bumpScale: bump })
  material.onBeforeCompile = (shader) => {
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>\n${PATCHES}`)
      .replace('#include <normal_fragment_maps>', SAFE_BUMP)
      .replace('#include <map_fragment>', GRAIN)
      .replace('#include <lights_physical_fragment>', WEATHER)
  }
  material.customProgramCacheKey = () => 'pier-boards'
  return material
}

/** The same picture turned and spread for things that stand up, so the grain runs up a post: one copy covers `span` metres */
export function uprightGrain(planks: THREE.Texture, span: number, density: number): THREE.Texture {
  const upright = planks.clone()
  upright.wrapS = upright.wrapT = THREE.RepeatWrapping
  upright.repeat.setScalar(1 / (span * density))
  upright.needsUpdate = true
  return upright
}

export type Weathering = {
  /** What the scan's daylight colours are multiplied by to bring them into this night */
  tint: [number, number, number]
  /** How much of what faces up is under snow: 0 none, 1 all of it */
  snow: number
  /** Below this height, in the thing's own axes, it is wet from the sea */
  waterline: number
  /** Parts made in code ride along in its geometry, in colours of their own */
  fitted?: boolean
}

const OWN_PARS = /* glsl */ `
  varying vec3 vOwn;
`

/** Parts made in code ride along in a scanned thing's geometry with their unwrapping set left of the picture: they show their own colour */
const SCAN = /* glsl */ `
  #ifdef USE_MAP
    float scanned = step(-0.5, vMapUv.x);
    diffuseColor.rgb *= mix(vec3(1.0), texture2D(map, vMapUv).rgb * uTint, scanned);
  #endif
`

const SETTLED = /* glsl */ `
  {
    vec3 up = inverseTransformDirection(normal, viewMatrix);
    float snow = smoothstep(0.78, 0.96, up.y) * smoothstep(1.0 - uSnow - 0.07, 1.0 - uSnow + 0.07, pierCloud(vOwn.xz * 3.1));
    float frost = smoothstep(0.1, 0.7, up.y) * smoothstep(0.4, 0.7, pierCloud(vOwn.xz * 6.0 + vOwn.y * 3.0 + 5.0)) * 0.3;
    float wet = (1.0 - smoothstep(uWater, uWater + 0.22, vOwn.y)) * (1.0 - snow);
    diffuseColor.rgb *= 1.0 - 0.5 * wet;
    diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.55, 0.62, 0.7), frost * (1.0 - wet));
    diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.87, 0.91, 0.96), snow);
    roughnessFactor = mix(mix(roughnessFactor, 0.28, wet), 0.85, snow);
    normal = normalize(mix(normal, normalize(vNormal) * faceDirection, snow * 0.8));
  }
  #include <lights_physical_fragment>
`

/**
 * A scanned thing as it stands out here: its own pictures darkened to the night, snow settled in patches on whatever
 * faces up, frost on the rest, wet and dark near the water.
 */
export function weathered(from: THREE.MeshStandardMaterial, { tint, snow, waterline, fitted = false }: Weathering, key: string): THREE.MeshStandardMaterial {
  const material = new THREE.MeshStandardMaterial({ map: from.map, normalMap: from.normalMap, roughness: 0.82, vertexColors: fitted, side: from.side })
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, { uTint: { value: new THREE.Vector3(...tint) }, uSnow: { value: snow }, uWater: { value: waterline } })
    shader.vertexShader = shader.vertexShader.replace('#include <common>', `#include <common>\n${OWN_PARS}`).replace('#include <begin_vertex>', '#include <begin_vertex>\nvOwn = position;')
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>\nuniform vec3 uTint;\nuniform float uSnow;\nuniform float uWater;\n${OWN_PARS}${PATCHES}`)
      .replace('#include <map_fragment>', SCAN)
      .replace('#include <lights_physical_fragment>', SETTLED)
  }
  material.customProgramCacheKey = () => `pier-${key}`
  return material
}

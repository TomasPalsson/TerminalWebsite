import * as THREE from 'three'

/** A drake is drawn as the model is painted: white back and breast, black belly and cap */
const DRAKE = new THREE.Color(1, 1, 1)
/** A hen is barred brown all over */
const HEN = new THREE.Color('#7a6248')

/** Of every three eiders, one is a hen */
export const isHen = (i: number) => i % 3 === 2

/** What a duck's instance colour is: the drakes' white tells the shader to leave the painting alone */
export const plumage = (i: number) => (isHen(i) ? HEN : DRAKE)

/** Gives each eider of the raft its colours. Call once the instanced mesh exists. */
export function dressEiders(mesh: THREE.InstancedMesh) {
  for (let i = 0; i < mesh.count; i++) mesh.setColorAt(i, plumage(i))
  if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true
}

/**
 * The hen out of the drake: where the instance colour is not white, the painting's light and dark only shade the
 * brown, so the drake's black and white turn into soft bars.
 */
const HEN_FEATHERS = /* glsl */ `
  #ifdef USE_COLOR
    float eiderLight = dot(diffuseColor.rgb, vec3(0.3, 0.6, 0.1));
    float eiderHen = step(vColor.g, 0.99);
    diffuseColor.rgb = mix(diffuseColor.rgb, vColor * (0.45 + 0.7 * eiderLight), eiderHen);
  #endif
`

/** Feathers hold the sky's light: a little of their own colour shows however dark the night */
const SKY_ON_FEATHERS = /* glsl */ `
  #include <emissivemap_fragment>
  totalEmissiveRadiance += diffuseColor.rgb * vec3(0.62, 0.71, 0.8) * 0.2;
`

/** The eiders' feathers: the scanned bird's own painting, a hen's brown for some, never lost in the dark */
export function eiderMaterial(source: THREE.MeshStandardMaterial): THREE.MeshStandardMaterial {
  const material = new THREE.MeshStandardMaterial({ map: source.map, roughness: 0.7, metalness: 0 })
  material.onBeforeCompile = (shader) => {
    shader.fragmentShader = shader.fragmentShader.replace('#include <color_fragment>', HEN_FEATHERS).replace('#include <emissivemap_fragment>', SKY_ON_FEATHERS)
  }
  return material
}

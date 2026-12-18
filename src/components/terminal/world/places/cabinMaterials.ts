import * as THREE from 'three'
import { worldUniforms } from '../worldUniforms'
import { GROUND } from './cabinDims'
import { dress, type Dressing } from './dressLook'

/** Lets some of the aurora's colour fall on a surface from above, as the land's own snow does */
function withAurora(material: THREE.MeshStandardMaterial, strength: number, base = 0.3, darkOnly = false) {
  material.onBeforeCompile = (shader) => {
    shader.uniforms.uAuroraTint = worldUniforms.uAuroraTint
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform vec3 uAuroraTint;')
      .replace(
        '#include <lights_fragment_end>',
        `#include <lights_fragment_end>
        vec3 skyN = inverseTransformDirection(normal, viewMatrix);
        reflectedLight.indirectDiffuse += diffuseColor.rgb * ${darkOnly ? '(1.0 - smoothstep(0.03, 0.1, dot(diffuseColor.rgb, vec3(0.3, 0.55, 0.15))))' : '1.0'} * uAuroraTint * (${base.toFixed(2)} + ${(1 - base).toFixed(2)} * skyN.y) * ${strength.toFixed(2)};`
      )
  }
  return material
}

/** Black-stained timber, steel and stone: `aLook` says which (dressLook.ts), the scans say how worn */
export function timberMaterial(dressing: Omit<Dressing, 'key' | 'foot' | 'snow' | 'rime' | 'tint'>): THREE.MeshStandardMaterial {
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.8, emissive: '#070a10', side: THREE.DoubleSide })
  // Dark boards need a stronger wash than snow to show their relief on the walls the moon misses; pale things (log ends) are left out so they do not turn green
  return dress(withAurora(m, 1.4, 0.55, true), { ...dressing, tint: [0.5, 0.5, 0.52], foot: GROUND, snow: 0.8, rime: 1, lift: 0.035, key: 'cabin' })
}

/** Snow that lies on the cabin, the same pale blue-white as the land's, with the aurora's light in it */
export function snowCoat(): THREE.MeshStandardMaterial {
  return withAurora(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.85, envMapIntensity: 0.35 }), 0.17)
}

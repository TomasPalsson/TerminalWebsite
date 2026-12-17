import * as THREE from 'three'
import { worldUniforms } from '../worldUniforms'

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

/** Long fibres running up and down, seamless across: stained boards, weathered steel, stone alike */
export function grainMap(): THREE.CanvasTexture {
  const size = 256
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = size
  const c = canvas.getContext('2d')
  if (!c) return new THREE.CanvasTexture(canvas)
  const pixels = c.createImageData(size, size)
  const hash = (a: number, b: number) => (Math.imul(a * 374761393 + b * 668265263, 1274126177) >>> 8) / 16777216
  const wave = (x: number, y: number, fx: number, fy: number) => {
    const [px, py] = [(x * fx) | 0, (y * fy) | 0]
    return hash(px % (size * fx), py % Math.max(1, size * fy))
  }
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const fibre = wave(x, y, 0.5, 0.02) * 0.5 + wave(x, y, 0.25, 0.008) * 0.3 + wave(x, y, 1, 0.05) * 0.2
      const v = 120 + fibre * 110
      pixels.data.set([v, v, v, 255], (y * size + x) * 4)
    }
  }
  c.putImageData(pixels, 0, 0)
  const map = new THREE.CanvasTexture(canvas)
  map.wrapS = map.wrapT = THREE.RepeatWrapping
  map.anisotropy = 8
  return map
}

/** Black-stained timber, steel and stone: vertex colours say which, the grain says how worn */
export function timberMaterial(grain: THREE.Texture): THREE.MeshStandardMaterial {
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.66, emissive: '#070a10', map: grain, bumpMap: grain, bumpScale: 0.9, side: THREE.DoubleSide })
  // Dark boards need a stronger wash than snow to show their relief on the walls the moon misses; pale things (log ends) are left out so they do not turn green
  return withAurora(m, 1.4, 0.55, true)
}

/** Snow that lies on the cabin, the same pale blue-white as the land's, with the aurora's light in it */
export function snowCoat(): THREE.MeshStandardMaterial {
  return withAurora(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.85, envMapIntensity: 0.35 }), 0.17)
}

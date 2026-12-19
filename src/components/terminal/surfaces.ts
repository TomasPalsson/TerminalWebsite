import { useTexture } from '@react-three/drei'
import * as THREE from 'three'
import { versioned } from '../../utils/assetVersions'

const prepare = (texture: THREE.Texture, repeat: [number, number], srgb: boolean) => {
  const t = texture.clone()
  t.wrapS = THREE.RepeatWrapping
  t.wrapT = THREE.RepeatWrapping
  t.repeat.set(...repeat)
  t.anisotropy = 8
  if (srgb) t.colorSpace = THREE.SRGBColorSpace
  t.needsUpdate = true
  return t
}

type SurfaceName = 'floor' | 'walnut'
const cache = new Map<string, { map: THREE.Texture; normalMap: THREE.Texture; roughnessMap: THREE.Texture }>()

/** Tiling PBR texture set from /textures, ready to spread onto a standard material */
export function useSurface(name: SurfaceName, repeat: [number, number]) {
  const [color, normal, rough] = useTexture(['color', 'normal', 'rough'].map((kind) => versioned(`/textures/${name}-${kind}.webp`)))
  const key = `${name}:${repeat.join('x')}`
  let surface = cache.get(key)
  if (!surface) {
    surface = { map: prepare(color, repeat, true), normalMap: prepare(normal, repeat, false), roughnessMap: prepare(rough, repeat, false) }
    cache.set(key, surface)
  }
  return surface
}

const concreteCache = new Map<string, THREE.Texture>()

/** Concrete used both as colour and (in greyscale) as a bump map on the walls */
export function useConcrete(repeat: [number, number]) {
  const source = useTexture(versioned('/textures/concrete-color.webp'))
  const key = repeat.join('x')
  let texture = concreteCache.get(key)
  if (!texture) {
    texture = prepare(source, repeat, true)
    concreteCache.set(key, texture)
  }
  return texture
}

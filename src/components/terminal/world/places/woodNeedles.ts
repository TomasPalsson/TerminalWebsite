import * as THREE from 'three'
import { versioned } from '../../../../utils/assetVersions'

/**
 * The needles of the conifers: scanned fir twigs laid out as boughs by scripts/bake-foliage.mjs. The picture holds two
 * halves of a bough, each from its stem out to its tips, the stems back to back along the middle of the picture.
 */
export const NEEDLES_URL = versioned('/textures/scan-needles.webp')
/** Different halves in the picture: a bough takes one for each side */
export const HALVES = 2
/** A corner of the picture that is plain opaque white: everything that is not needles points its uvs here */
export const SOLID_UV: [number, number] = [0.998, 0.004]

/** The part of the picture half `i` of a bough lives in: u at the trunk and at the tip, v at the stem and at the outer edge */
export function halfRect(i: number): { u0: number; u1: number; stem: number; edge: number } {
  return i % HALVES === 0 ? { u0: 0.002, u1: 0.975, stem: 0.501, edge: 0.998 } : { u0: 0.002, u1: 0.975, stem: 0.499, edge: 0.002 }
}

/** How the picture is to be read: colour, with small copies of itself for far away */
export function dressNeedles(loaded: THREE.Texture | THREE.Texture[]) {
  ;[loaded].flat().forEach((texture) => {
    texture.colorSpace = THREE.SRGBColorSpace
    texture.anisotropy = 8
    texture.generateMipmaps = true
    texture.minFilter = THREE.LinearMipmapLinearFilter
    texture.needsUpdate = true
  })
}

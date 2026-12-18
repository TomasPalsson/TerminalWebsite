import * as THREE from 'three'
import { mergeParts, type Part } from '../../room/geometry'
import { seededRandom } from '../../random'
import { groundAt } from '../terrain'
import { worldUniforms } from '../worldUniforms'
import { LIP, POOL, TOP, WATER, edgeLine } from './fossLayout'

/**
 * What the frost has made of the waterfall's spray: curtains of icicles hanging from the cap rock on both sides of
 * the live water, longest next to it. One geometry, one material.
 */

const ICE = ['#dcebf3', '#c3dfec', '#eef6fa', '#d0e6f0']
/** Icicles hang from the cap's edge this far either side of the water, metres */
const CURTAIN = { from: WATER.half + 0.15, to: 5.4 } as const

/** A spike of ice hanging from y = 0: thick at the root, lumpy on the way down, a point at the end */
export function icicle(length: number, width: number, seed: number): THREE.BufferGeometry {
  const g = new THREE.CylinderGeometry(width, 0.006, length, 5, 4, true).translate(0, -length / 2, 0)
  const p = g.attributes.position
  for (let i = 0; i < p.count; i++) {
    const down = -p.getY(i) / length
    // It grew in fits: thicker and thinner by turns, and never quite plumb
    const swell = 1 + 0.35 * Math.sin(down * 9 + seed) * (1 - down)
    p.setXYZ(i, p.getX(i) * swell + Math.sin(seed * 3) * 0.04 * down * length, p.getY(i), p.getZ(i) * swell + Math.cos(seed * 5) * 0.04 * down * length)
  }
  g.computeVertexNormals()
  return g
}

/** The curtains: the nearer the water the longer, and every so often one that has reached the ground */
function curtainParts(): Part[] {
  const random = seededRandom(81)
  const out: Part[] = []
  edgeLine(0.17).forEach(([x, z], n) => {
    const off = Math.abs(x - LIP.x)
    if (off < CURTAIN.from || off > CURTAIN.to || z > LIP.z + 1.6 || random() < 0.2) return
    const near = 1 - (off - CURTAIN.from) / (CURTAIN.to - CURTAIN.from)
    const room = TOP - 0.32 - Math.max(groundAt(x, z - 0.2), POOL.y)
    const long = Math.min(room * 0.72, (0.25 + 4.2 * near ** 1.6) * (0.35 + random() * 0.65))
    const wide = 0.03 + long * 0.026
    out.push({ shape: icicle(long, wide, n), color: ICE[n % ICE.length], at: [x + (random() - 0.5) * 0.1, TOP - 0.3, z - 0.12 - random() * 0.12] })
  })
  return out
}

/** All the ice. Its ball is its own: the icicles are thin and long, and stand well clear of the middle. */
export function iceGeometry(): THREE.BufferGeometry {
  const g = mergeParts(curtainParts())
  g.computeBoundingSphere()
  return g
}

/**
 * Ice by moonlight: smooth and wet, blue within, taking the sky's colour at its edges. It is lit as everything is,
 * and gives a little light back of its own so that the curtains read against black rock.
 */
export function iceMaterial(): THREE.MeshStandardMaterial {
  const material = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.16, metalness: 0, emissive: '#0d2c3d', emissiveIntensity: 0.3 })
  material.onBeforeCompile = (shader) => {
    shader.uniforms.uAuroraTint = worldUniforms.uAuroraTint
    shader.fragmentShader = `uniform vec3 uAuroraTint;\n${shader.fragmentShader}`.replace(
      '#include <emissivemap_fragment>',
      `#include <emissivemap_fragment>
      float iceRim = pow(1.0 - abs(dot(normalize(normal), normalize(vViewPosition))), 2.5);
      totalEmissiveRadiance += (vec3(0.1, 0.22, 0.3) + uAuroraTint * 0.5) * iceRim * 0.5;`
    )
  }
  material.customProgramCacheKey = () => 'foss-ice'
  return material
}

import * as THREE from 'three'
import { mergeParts, type Part } from '../../room/geometry'
import { seededRandom } from '../../random'
import { SEA_LEVEL, groundAt, noise2 } from '../terrain'
import { worldUniforms } from '../worldUniforms'
import { roofAt } from './fossColumns'
import { LEDGE, LIP, OUTFLOW, POOL, WATER, capped, inward, rimLine } from './fossLayout'
import { boulder } from './lighthouseGeometry'

/**
 * What the frost has made of the waterfall's spray. A fringe of icicles under the cap's edge all round the
 * horseshoe; either side of the live water, where most spray freezes, thick blue pipes that have grown together
 * like an organ's, one or two of them down to the ground;
 * crusts of ice on the stones under the ledge, and shelves of it along the outflow. One geometry, one material.
 */

const [THIN, THICK] = [['#dcebf3', '#c3dfec', '#eef6fa', '#d0e6f0'], ['#a9c6d6', '#b9d2df', '#9dbdd0', '#c4d9e4']]
/** The organ pipes hang this far either side of the middle of the water, metres */
const PIPES = { from: WATER.half + 0.3, to: WATER.half + 2.3 } as const

/** A spike of ice hanging from y = 0: thick at the root, lumpy on the way down, a point at the end (or a foot, if it `stands`) */
export function icicle(length: number, width: number, seed: number, sides = 5, stands = false): THREE.BufferGeometry {
  const g = new THREE.CylinderGeometry(width, stands ? width * 0.8 : 0.006, length, sides, sides > 5 ? 6 : 3, true).translate(0, -length / 2, 0)
  const p = g.attributes.position
  for (let i = 0; i < p.count; i++) {
    const down = -p.getY(i) / length
    const round = Math.atan2(p.getZ(i), p.getX(i))
    // It grew in fits: thicker and thinner by turns, fluted where water ran down it, and never quite plumb
    const fits = 0.35 * Math.sin(down * 9 + seed) * (1 - down) + (sides > 5 ? 0.22 * Math.sin(round * 3 + down * 5 + seed) + 0.25 * (noise2(down * 7 + seed, round) - 0.5) : 0)
    const swell = 1 + fits + (stands ? 0.9 * down ** 3 : 0)
    p.setXYZ(i, p.getX(i) * swell + Math.sin(seed * 3) * 0.04 * down * length, p.getY(i), p.getZ(i) * swell + Math.cos(seed * 5) * 0.04 * down * length)
  }
  g.computeVertexNormals()
  return g
}

/** The fringe under the cap's edge, and the pipes either side of the water */
function hangingParts(): Part[] {
  const random = seededRandom(81)
  const out: Part[] = []
  const line = rimLine(150)
  line.forEach(([x, z], n) => {
    const off = Math.abs(x - LIP.x)
    if (off < WATER.half + 0.1 || capped(z) < 0.6) return
    const [ix, iz] = inward(line, n)
    const root = roofAt(x, z) + 0.75
    const room = root - Math.max(groundAt(x - ix * 0.2, z - iz * 0.2), POOL.y) - 0.1
    const piped = off > PIPES.from && off < PIPES.to && z < LIP.z + 1
    if (piped) {
      // Longest next to the water; two that have reached the ground and stand on it
      const near = 1 - (off - PIPES.from) / (PIPES.to - PIPES.from)
      const stands = n % 14 === 4
      const long = stands ? room + 0.3 : Math.min(room * 0.8, (1.2 + 4.6 * near ** 0.8) * (0.55 + random() * 0.45))
      const wide = 0.09 + 0.1 * near + random() * 0.06
      out.push({ shape: icicle(long, wide, n, 6, stands), color: THICK[n % THICK.length], at: [x - ix * (0.1 + random() * 0.25), root, z - iz * (0.1 + random() * 0.25)] })
    }
    if (random() < (piped ? 0.5 : 0.35)) return
    const long = Math.min(room * 0.6, (0.25 + random() * random() * 1.9) * (off < 5 ? 1.3 : 0.8))
    out.push({ shape: icicle(long, 0.025 + long * 0.028, n + 500, 4), color: THIN[n % THIN.length], at: [x - ix * (0.12 + random() * 0.12) + (random() - 0.5) * 0.1, root - 0.05, z - iz * (0.12 + random() * 0.12)] })
  })
  return out
}

/** Crusts on the stones under the ledge, where the spray lands, and shelves along the strands of the outflow */
function crustParts(): Part[] {
  const random = seededRandom(89)
  const out: Part[] = []
  for (let k = 0; k < 12; k++) {
    const [x, z] = [LEDGE.x + (random() - 0.5) * 7.5, LEDGE.from - 0.5 - random() * 1.3]
    if (Math.hypot(x - POOL.x, z - POOL.z) < POOL.r) continue
    const size = 0.3 + random() * 0.35
    out.push({ shape: boulder(size, k * 3 + 50, [1.2, 0.3, 1], 1), color: THICK[k % THICK.length], at: [x, groundAt(x, z) + 0.35 + random() * 0.4, z], turn: [(random() - 0.5) * 0.5, random() * 6, (random() - 0.5) * 0.5] })
  }
  OUTFLOW.forEach((strand, s) =>
    strand.slice(1, -1).forEach(([x, z, half], n) => {
      const side = (n + s) % 2 ? 1 : -1
      const [px, pz] = [x + side * (half + 0.25), z + (random() - 0.5) * 0.4]
      const size = 0.35 + random() * 0.3
      out.push({ shape: boulder(size, n * 7 + s * 31, [1, 0.09, 0.7], 1), color: THIN[(n + s) % THIN.length], at: [px, Math.max(groundAt(px, pz), SEA_LEVEL) + 0.07, pz], turn: [0, random() * 6, 0] })
    })
  )
  return out
}

/** All the ice. Its ball is its own: the icicles are thin and long, and stand well clear of the middle. */
export function iceGeometry(): THREE.BufferGeometry {
  const g = mergeParts([...hangingParts(), ...crustParts()])
  g.computeBoundingSphere()
  return g
}

/**
 * Ice by moonlight: smooth and wet, blue within, taking the sky's colour at its edges. It is lit as everything is,
 * and gives a little light back of its own so that it reads against black rock. Every face of it is flat: it is
 * cut like glass, not blown.
 */
export function iceMaterial(): THREE.MeshStandardMaterial {
  const material = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.16, metalness: 0, emissive: '#0d2c3d', emissiveIntensity: 0.3, flatShading: true })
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

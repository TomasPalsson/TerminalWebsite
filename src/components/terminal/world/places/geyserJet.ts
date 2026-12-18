import * as THREE from 'three'
import { seededRandom } from '../../random'
import { WIND } from '../heath'
import type { Quality } from '../../quality'
import { MOON } from '../sky'
import { worldUniforms } from '../worldUniforms'
import { PLUME, TALLEST, type Burst } from './geyserCycle'
import { FRAG, VERT } from './geyserJetShader'
import { fogUniforms } from './springWater'

/**
 * Everything of the geyser that is in the air besides the jet itself (geyserColumn.ts), as one cloud of puffs that
 * each work out where they are from the time (geyserJetShader.ts). Spray: drops and clots thrown out of the jet,
 * each on its own arc. Sheets: the water that has spent its speed at the top and comes down again in veils, leaning
 * off downwind. Steam: what boils off the column, climbs well above it and is carried away for half a minute.
 * The wisp that always stands over the pool; the steam off the runs where the fallen water drains down the apron;
 * and the spits the pool throws up in the seconds before it domes. Nothing is uploaded while they fly: a burst is
 * two numbers, when and how strong.
 */

export const [SPRAY, STEAM, WISP, SHEET, RUNOFF, SPIT] = [0, 1, 2, 3, 4, 5]
/** The kinds are dealt in this order over and over, so that the first puffs of the list are a fair share of all */
const KINDS = [SPRAY, STEAM, WISP, SPRAY, SHEET, STEAM, WISP, SPRAY, RUNOFF, STEAM, SPIT, SPRAY]
/** How many puffs a graphics card of each kind is given */
export const PUFFS: Record<Quality, number> = { high: 228, medium: 168, low: 85, minimal: 50 }
/** How hard the wind carries steam, metres a second */
const BLOW = 1.5

export function jetGeometry(count = PUFFS.high): THREE.InstancedBufferGeometry {
  const random = seededRandom(909)
  const g = new THREE.InstancedBufferGeometry()
  const plane = new THREE.PlaneGeometry(1, 1)
  g.index = plane.index
  g.setAttribute('position', plane.attributes.position)
  g.setAttribute('uv', plane.attributes.uv)
  const [seed, kind] = [new Float32Array(count * 4), new Float32Array(count)]
  for (let i = 0; i < count; i++) {
    // Each kind is dealt its launch moments evenly, so that a thinned cloud has no holes in time
    const turn = (Math.floor(i / KINDS.length) * 0.618 + random() * 0.1) % 1
    seed.set([turn, random(), random(), random()], i * 4)
    kind[i] = KINDS[i % KINDS.length]
  }
  g.setAttribute('aSeed', new THREE.InstancedBufferAttribute(seed, 4))
  g.setAttribute('aKind', new THREE.InstancedBufferAttribute(kind, 1))
  g.instanceCount = count
  // The column, and the steam as far as the wind takes it before it is gone
  const far = BLOW * PLUME.most * 0.75
  g.boundingSphere = new THREE.Sphere(new THREE.Vector3((WIND[0] * far) / 2, (TALLEST + PLUME.climb) / 2, (WIND[1] * far) / 2), far / 2 + 14)
  return g
}

export type Jet = { material: THREE.ShaderMaterial; bursts: THREE.Vector2[]; few: { value: number }; next: { value: number } }

/** The cloud's material. `bursts` are the two eruptions it can draw at once: write a new one over the older. `next` is when the pool will burst again. */
export function jetMaterial(): Jet {
  const bursts = [new THREE.Vector2(-1e4, 0), new THREE.Vector2(-1e4, 0)]
  const [few, next] = [{ value: 0 }, { value: 1e4 }]
  const uniforms = {
    uTime: worldUniforms.uTime,
    uTint: worldUniforms.uAuroraTint,
    uActivity: worldUniforms.uActivity,
    uBlow: worldUniforms.uWind,
    uBurst: { value: bursts },
    uNext: next,
    uWind: { value: new THREE.Vector2(WIND[0] * BLOW, WIND[1] * BLOW) },
    uMoon: { value: MOON },
    uFew: few,
    ...fogUniforms(),
  }
  return { material: new THREE.ShaderMaterial({ vertexShader: VERT, fragmentShader: FRAG, uniforms, transparent: true, depthWrite: false, fog: true }), bursts, few, next }
}

/** Gives the cloud a burst to draw, in the place of the older of its two */
export function launch(jet: Jet, burst: Burst, nth: number): void {
  jet.bursts[nth % 2].set(burst.at, burst.power)
}

/** Tells the cloud when the pool bursts next, so that it spits beforehand: not before a second burst, which gives no warning */
export function warn(jet: Jet, at: number, second: boolean): void {
  jet.next.value = second ? 1e4 : at
}

/** Draws as many puffs as this kind of graphics card is given, each a little more where they are few */
export function thin(cloud: THREE.InstancedBufferGeometry, jet: Jet, quality: Quality): void {
  cloud.instanceCount = Math.min(PUFFS[quality], cloud.attributes.aKind.count)
  jet.few.value = quality === 'low' || quality === 'minimal' ? 1 : 0
}

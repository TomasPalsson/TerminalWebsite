import * as THREE from 'three'
import { meshesOf, plainGeometry } from '../creatures/models'
import { groundAt, slopeAt } from '../terrain'
import { worldUniforms } from '../worldUniforms'
import type { Rock, Stump } from './woodLayout'
import { FADE, FADE_PARS, FADE_VERTEX_PARS, Stand, fadeVertex, type Level } from './woodLod'
import { GRAIN } from './woodShader'

/** The scanned stump stands on a skirt of forest floor this high, which goes under the snow; its cut is this wide */
const STUMP_SKIRT = 0.22
const STUMP_RADIUS = 0.33

type Look = {
  /** How level a face must be to hold snow, 0..1 */
  cap: number
  /** How far up the foot the drift reaches, in metres */
  drift: number
  /** How much of the scan's own colour is taken away, and what the rest is tinted: the scans are of warm daylight, the land is basalt at night */
  grey: number
  tint: [number, number, number]
}

const VERTEX_PARS = /* glsl */ `
  attribute float aFoot;
  varying float vFoot;
  varying vec3 vAt;
`

/** How far above the snow a point is: written into a rock when it is laid down, into the stump for its size as scanned */
const VERTEX = /* glsl */ `
  vec4 at4 = vec4(transformed, 1.0);
  #ifdef USE_INSTANCING
    at4 = instanceMatrix * at4;
    vFoot = aFoot * length(instanceMatrix[1].xyz);
  #else
    vFoot = aFoot;
  #endif
  vAt = (modelMatrix * at4).xyz;
`

/** Snow caps whatever faces up and banks against the foot; under it the scan's own roughness is smoothed away */
const SNOW = /* glsl */ `
  vec3 lean = inverseTransformDirection(normalize(mix(normalize(vNormal), normal, 0.35)), viewMatrix);
  float lumps = grain(vAt * 2.7) * 0.6 + grain(vAt * 9.0) * 0.4;
  float cap = smoothstep(uCap, uCap + 0.24, lean.y + (lumps - 0.5) * 0.4);
  float drift = smoothstep(uDrift, uDrift * 0.2, vFoot + (lumps - 0.5) * uDrift * 0.8);
  float snow = max(cap, drift);
  diffuseColor.rgb = mix(diffuseColor.rgb, vec3(dot(diffuseColor.rgb, vec3(0.3, 0.6, 0.1))), uGrey) * uTint;
  // At the very foot the snow is the drift round a thing, which should not stand out from the snow it lies on
  float lying = 1.0 - smoothstep(0.04, 0.1, vFoot);
  diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.86, 0.9, 0.96) * (0.95 + 0.1 * grain(vAt * 31.0)) * (1.0 - 0.1 * lying), snow);
  roughnessFactor = mix(roughnessFactor, 0.85, snow);
  normal = normalize(mix(normal, normalize(vNormal), snow * 0.8));
`

/** The scan's own colours and surface, darkened to a winter night, with snow lying on it */
function snowed(from: THREE.MeshStandardMaterial, { cap, drift, grey, tint }: Look, key: string, span?: { value: THREE.Vector3 }): THREE.MeshStandardMaterial {
  const material = new THREE.MeshStandardMaterial({ map: from.map, normalMap: from.normalMap, roughness: 0.92 })
  // What comes and goes with the distance (woodLod.ts) is handed over at the spot each instance stands on
  const [pars, fadeAt, fadePars, fade] = span ? [FADE_VERTEX_PARS, fadeVertex('modelMatrix * instanceMatrix[3]'), FADE_PARS, FADE] : ['', '', '', '']
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, { uAuroraTint: worldUniforms.uAuroraTint, uCap: { value: cap }, uDrift: { value: drift }, uGrey: { value: grey }, uTint: { value: new THREE.Vector3(...tint) }, ...(span ? { uSpan: span } : {}) })
    shader.vertexShader = shader.vertexShader.replace('#include <common>', `#include <common>\n${VERTEX_PARS}${pars}`).replace('#include <begin_vertex>', `#include <begin_vertex>\n${VERTEX}${fadeAt}`)
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>\nuniform vec3 uAuroraTint;\nuniform float uCap;\nuniform float uDrift;\nuniform float uGrey;\nuniform vec3 uTint;\nvarying float vFoot;\nvarying vec3 vAt;\n${GRAIN}${fadePars}`)
      .replace('#include <map_fragment>', `${fade}\n#include <map_fragment>`)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>\n${SNOW}`)
      // Lit by the whole sky as the trees are: a cool fill, and the aurora's glow on the snow
      .replace(
        '#include <emissivemap_fragment>',
        `#include <emissivemap_fragment>
        totalEmissiveRadiance += diffuseColor.rgb * mix(vec3(0.16, 0.18, 0.23), mix(vec3(0.075, 0.095, 0.14) + uAuroraTint * 0.07, uAuroraTint * 0.085, lying), snow);`
      )
  }
  material.customProgramCacheKey = () => `stone-${key}-${span ? 1 : 0}`
  return material
}

const skinOf = (model: THREE.Object3D) => meshesOf(model)[0].material as THREE.MeshStandardMaterial

const SHAPES = new WeakMap<THREE.Object3D, THREE.BufferGeometry[]>()

/** Every shape of a baked set in metres, each scaled so that half its longest side is 1 */
export function unitShapes(model: THREE.Object3D): THREE.BufferGeometry[] {
  let shapes = SHAPES.get(model)
  if (!shapes) {
    shapes = meshesOf(model).map((mesh) => {
      const g = plainGeometry(mesh)
      const size = g.boundingBox?.getSize(new THREE.Vector3()) ?? new THREE.Vector3(2, 2, 2)
      return g.scale(...new THREE.Vector3().setScalar(2 / Math.max(size.x, size.z)).toArray())
    })
    SHAPES.set(model, shapes)
  }
  return shapes
}

const SCRATCH = { m: new THREE.Matrix4(), q: new THREE.Quaternion(), e: new THREE.Euler(0, 0, 0, 'YXZ'), p: new THREE.Vector3(), s: new THREE.Vector3(), n: new THREE.Matrix3(), v: new THREE.Vector3() }

/** Lays rocks down as one geometry: each turned, tipped and part sunk, every vertex knowing how far above the snow it is */
export function rockGeometry(shapes: THREE.BufferGeometry[], rocks: Rock[]): THREE.BufferGeometry {
  const { m, q, e, p, s, n, v } = SCRATCH
  const shapeOf = (rock: Rock) => shapes[rock.part % shapes.length]
  const count = rocks.reduce((sum, rock) => sum + shapeOf(rock).attributes.position.count, 0)
  const [pos, nor, uv, foot] = [new Float32Array(count * 3), new Float32Array(count * 3), new Float32Array(count * 2), new Float32Array(count)]
  const idx: number[] = []
  let base = 0
  rocks.forEach((rock) => {
    const shape = shapeOf(rock)
    const height = (shape.boundingBox?.max.y ?? 1) * rock.r
    // The land under one rock is as good as a plane: asking it for every vertex is what would take the time
    const level = groundAt(rock.x, rock.z)
    const [slopeX, slopeZ] = slopeAt(rock.x, rock.z)
    q.setFromEuler(e.set(rock.tilt, rock.yaw, rock.tilt * 0.6))
    m.compose(p.set(rock.x, level - height * rock.sink, rock.z), q, s.setScalar(rock.r))
    n.getNormalMatrix(m)
    const { position, normal, uv: map } = shape.attributes
    for (let i = 0; i < position.count; i++) {
      const at = base + i
      v.fromBufferAttribute(position, i).applyMatrix4(m).toArray(pos, at * 3)
      foot[at] = v.y - level - slopeX * (v.x - rock.x) - slopeZ * (v.z - rock.z)
      v.fromBufferAttribute(normal, i).applyMatrix3(n).normalize().toArray(nor, at * 3)
      uv[at * 2] = map.getX(i)
      uv[at * 2 + 1] = map.getY(i)
    }
    const index = shape.index
    if (index) for (let i = 0; i < index.count; i++) idx.push(base + index.getX(i))
    base += position.count
  })
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3))
  g.setAttribute('normal', new THREE.BufferAttribute(nor, 3))
  g.setAttribute('uv', new THREE.BufferAttribute(uv, 2))
  g.setAttribute('aFoot', new THREE.BufferAttribute(foot, 1))
  g.setIndex(idx)
  return g
}

/** Squares of land this many metres wide get a mesh of rocks each */
export const ROCK_CELL = 44

/** Rocks sorted by the square of land they lie in */
export function byCell<T extends { x: number; z: number }>(things: T[], cell = ROCK_CELL): T[][] {
  const cells = new Map<string, T[]>()
  things.forEach((thing) => {
    const key = `${Math.floor(thing.x / cell)},${Math.floor(thing.z / cell)}`
    cells.set(key, [...(cells.get(key) ?? []), thing])
  })
  return [...cells.values()]
}

/** The scanned rocks, a mesh for each square of the land, so that those behind the walker and those far from the moon's shadows cost nothing */
export function rocksMeshes(model: THREE.Object3D, rocks: Rock[]): THREE.Mesh[] {
  const look = snowed(skinOf(model), { cap: 0.42, drift: 0.2, grey: 0.7, tint: [1.5, 1.6, 1.85] }, 'rocks')
  return byCell(rocks).map((some) => {
    const mesh = new THREE.Mesh(rockGeometry(unitShapes(model), some), look)
    mesh.geometry.computeBoundingSphere()
    mesh.castShadow = mesh.receiveShadow = true
    return mesh
  })
}

/**
 * Where a stump stands and how big: the scan's skirt of forest floor goes under the ground, and the whole of it leans
 * with the land (its sides stay upright), so the drift at its foot lies on the snow all the way round.
 */
export function stumpMatrix(stump: Stump, into: THREE.Matrix4): THREE.Matrix4 {
  const { q, e, p, s } = SCRATCH
  const wide = stump.radius / STUMP_RADIUS
  const tall = wide * stump.tall
  into.compose(p.set(0, -STUMP_SKIRT * tall, 0), q.setFromEuler(e.set(0, stump.yaw, 0)), s.set(wide, tall, wide))
  const [slopeX, slopeZ] = slopeAt(stump.x, stump.z)
  const m = into.elements
  for (let column = 0; column < 16; column += 4) m[column + 1] += slopeX * m[column] + slopeZ * m[column + 2]
  return into.setPosition(stump.x, groundAt(stump.x, stump.z) + m[13], stump.z)
}

/** What is made of the scan: where its wood begins, how much taller that stands, where it is sawn off, and the drift */
const STUMP_SHAPE = { wood: 0.27, waist: 0.86, stretch: 1.5, cut: 0.46, drift: 0.035, rim: 0.1, reach: 1.25 }
const smooth = THREE.MathUtils.smoothstep

/**
 * The scan is a low rotten stump on a wide mound of forest floor. Here the wood is stood up until its sides are bark
 * and sawn off level to carry a cap of snow, and the mound is pressed into a low drift that runs out, wider than it
 * was, to end under the snow around it. `aFoot` says how far above the drift each point is, in the scan's measure.
 */
export function stumpShape(g: THREE.BufferGeometry): THREE.BufferGeometry {
  const { wood, waist, stretch, cut, drift, rim, reach } = STUMP_SHAPE
  const at = g.attributes.position
  const foot = new Float32Array(at.count)
  for (let i = 0; i < at.count; i++) {
    const [x, y, z] = [at.getX(i), at.getY(i), at.getZ(i)]
    if (y >= wood) {
      const level = STUMP_SKIRT + (Math.min(y, cut) + Math.max(0, y - cut) * 0.12 - STUMP_SKIRT) * stretch
      const draw = THREE.MathUtils.lerp(waist, 1, smooth(y, wood, cut))
      at.setXYZ(i, x * draw, level, z * draw)
      foot[i] = level - STUMP_SKIRT - drift
    } else {
      const out = smooth(Math.hypot(x, z), 0.38, 0.8)
      const draw = THREE.MathUtils.lerp(waist, reach, out)
      at.setXYZ(i, x * draw, STUMP_SKIRT + drift * (1 - out) ** 2 - rim * out, z * draw)
      foot[i] = -drift
    }
  }
  g.setAttribute('aFoot', new THREE.BufferAttribute(foot, 1))
  g.computeVertexNormals()
  // The drift is lit as the snow around it is, not as the few flat faces it is made of
  const normal = g.attributes.normal
  for (let i = 0; i < at.count; i++) {
    if (foot[i] >= 0) continue
    const lean = 0.3 / Math.max(Math.hypot(at.getX(i), at.getZ(i)), 0.3)
    SCRATCH.v.set(at.getX(i) * lean, 1, at.getZ(i) * lean).normalize()
    normal.setXYZ(i, SCRATCH.v.x, SCRATCH.v.y, SCRATCH.v.z)
  }
  g.computeBoundingBox()
  g.computeBoundingSphere()
  return g
}

/**
 * Every stump, as instances of the one scanned: those near in a mesh that throws shadows, those further off in one
 * that does not, and none past where a thing so small is let go
 */
export function stumpsStand(model: THREE.Object3D, stumps: Stump[]): { stand: Stand; meshes: THREE.InstancedMesh[] } {
  const shape = stumpShape(plainGeometry(meshesOf(model)[0]))
  const levels = [true, false].map((near): Level[] => {
    const span = { value: new THREE.Vector3(-1e6, 1e6, 1) }
    const mesh = new THREE.InstancedMesh(shape, snowed(skinOf(model), { cap: 0.72, drift: 0.08, grey: 0.35, tint: [1.5, 1.45, 1.5] }, 'stump', span), stumps.length)
    mesh.castShadow = near
    mesh.receiveShadow = true
    return [{ mesh, span }]
  })
  const matrices = new Float32Array(stumps.length * 16)
  stumps.forEach((stump, i) => stumpMatrix(stump, SCRATCH.m).toArray(matrices, i * 16))
  const stand = new Stand(stumps, matrices, levels, () => 0, null, (reach) => reach.small)
  return { stand, meshes: levels.flat().map((l) => l.mesh) }
}

import * as THREE from 'three'
import { meshesOf, plainGeometry } from '../creatures/models'
import { groundAt, slopeAt } from '../terrain'
import { worldUniforms } from '../worldUniforms'
import type { Rock, Stump } from './woodLayout'
import { GRAIN } from './woodShader'

/** The scanned stump stands on a skirt of forest floor this high, which goes under the snow; its cut is this wide */
const STUMP_SKIRT = 0.22
const STUMP_RADIUS = 0.33

type Look = {
  /** How level a face must be to hold snow, 0..1 */
  cap: number
  /** How far up the foot the drift reaches, in metres */
  drift: number
  skirt: number
  /** How much of the scan's own colour is taken away, and what the rest is tinted: the scans are of warm daylight, the land is basalt at night */
  grey: number
  tint: [number, number, number]
}

const VERTEX_PARS = /* glsl */ `
  uniform float uSkirt;
  attribute float aFoot;
  varying float vFoot;
  varying vec3 vAt;
`

/** How far above the snow a point is: written into a rock when it is laid down, worked out for a stump from how it is sunk */
const VERTEX = /* glsl */ `
  vec4 at4 = vec4(transformed, 1.0);
  #ifdef USE_INSTANCING
    at4 = instanceMatrix * at4;
    vFoot = (position.y - uSkirt) * length(instanceMatrix[1].xyz);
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
  diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.86, 0.9, 0.96) * (0.95 + 0.1 * grain(vAt * 31.0)), snow);
  roughnessFactor = mix(roughnessFactor, 0.85, snow);
  normal = normalize(mix(normal, normalize(vNormal), snow * 0.8));
`

/** The scan's own colours and surface, darkened to a winter night, with snow lying on it */
function snowed(from: THREE.MeshStandardMaterial, { cap, drift, skirt, grey, tint }: Look, key: string): THREE.MeshStandardMaterial {
  const material = new THREE.MeshStandardMaterial({ map: from.map, normalMap: from.normalMap, roughness: 0.92 })
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, { uAuroraTint: worldUniforms.uAuroraTint, uSkirt: { value: skirt }, uCap: { value: cap }, uDrift: { value: drift }, uGrey: { value: grey }, uTint: { value: new THREE.Vector3(...tint) } })
    shader.vertexShader = shader.vertexShader.replace('#include <common>', `#include <common>\n${VERTEX_PARS}`).replace('#include <begin_vertex>', `#include <begin_vertex>\n${VERTEX}`)
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>\nuniform vec3 uAuroraTint;\nuniform float uCap;\nuniform float uDrift;\nuniform float uGrey;\nuniform vec3 uTint;\nvarying float vFoot;\nvarying vec3 vAt;\n${GRAIN}`)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>\n${SNOW}`)
      // Lit by the whole sky as the trees are: a cool fill, and the aurora's glow on the snow
      .replace(
        '#include <emissivemap_fragment>',
        `#include <emissivemap_fragment>
        totalEmissiveRadiance += diffuseColor.rgb * mix(vec3(0.16, 0.18, 0.23), vec3(0.075, 0.095, 0.14) + uAuroraTint * 0.07, snow);`
      )
  }
  material.customProgramCacheKey = () => `stone-${key}`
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

/** The scanned rocks of one part of the land, as a single mesh */
export function rocksMesh(model: THREE.Object3D, rocks: Rock[]): THREE.Mesh {
  const mesh = new THREE.Mesh(rockGeometry(unitShapes(model), rocks), snowed(skinOf(model), { cap: 0.42, drift: 0.2, skirt: 0, grey: 0.7, tint: [1.5, 1.6, 1.85] }, 'rocks'))
  mesh.castShadow = mesh.receiveShadow = true
  return mesh
}

/** Where a stump stands and how big: the scan's skirt of forest floor goes under the ground */
export function stumpMatrix(stump: Stump, into: THREE.Matrix4): THREE.Matrix4 {
  const { q, e, p, s } = SCRATCH
  const wide = stump.radius / STUMP_RADIUS
  const tall = wide * stump.tall
  return into.compose(p.set(stump.x, groundAt(stump.x, stump.z) - STUMP_SKIRT * tall, stump.z), q.setFromEuler(e.set(0, stump.yaw, 0)), s.set(wide, tall, wide))
}

/** Every stump, as instances of the one scanned */
export function stumpsMesh(model: THREE.Object3D, stumps: Stump[]): THREE.InstancedMesh {
  const mesh = new THREE.InstancedMesh(plainGeometry(meshesOf(model)[0]), snowed(skinOf(model), { cap: 0.72, drift: 0.07, skirt: STUMP_SKIRT, grey: 0.35, tint: [1.5, 1.45, 1.5] }, 'stump'), stumps.length)
  stumps.forEach((stump, i) => mesh.setMatrixAt(i, stumpMatrix(stump, SCRATCH.m)))
  mesh.instanceMatrix.needsUpdate = true
  mesh.computeBoundingSphere()
  mesh.castShadow = mesh.receiveShadow = true
  return mesh
}

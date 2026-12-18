import * as THREE from 'three'
import { worldUniforms } from '../worldUniforms'
import { antlerVertices, antlered, antlers, crowned } from './reindeerAntlers'

/** One animal's looks: its size beside a grown bull, its antlers beside his, how pale its winter coat, how much snow lies on it */
export type Look = { name: string; size: number; antlers: number; pale: number; snow: number }

/** A bull, four cows and this year's calf. Cows carry their antlers through the winter, slighter than a bull's */
export const LOOKS: Look[] = [
  { name: 'bull', size: 1, antlers: 1, pale: 0.3, snow: 0.3 },
  { name: 'old cow', size: 0.88, antlers: 0.72, pale: 0.8, snow: 0.4 },
  { name: 'cow', size: 0.85, antlers: 0.62, pale: 0.5, snow: 0.25 },
  { name: 'grey cow', size: 0.9, antlers: 0.67, pale: 0.65, snow: 0.35 },
  { name: 'young cow', size: 0.8, antlers: 0.55, pale: 0.4, snow: 0.2 },
  { name: 'calf', size: 0.62, antlers: 0.26, pale: 0.6, snow: 0.2 },
]

/** Where on the animal a point of its hide is, as the model stands: handed from the vertices to the paint below */
const WHERE = /* glsl */ `
  #include <begin_vertex>
  vBody = vec3(position.x, (position.y + 1.0) * 0.985, position.z);
  vBone = aBone;
`

/** Bone, pale enough to stand out against the night sky behind it: its colour, and what of it shows in the dark */
const BONE = new THREE.Color(0xd9cfb8)
const BONE_GLOW = new THREE.Color(0x8f8672).multiplyScalar(0.9)
const glsl = (c: THREE.Color) => `vec3(${c.r.toFixed(5)}, ${c.g.toFixed(5)}, ${c.b.toFixed(5)})`

/**
 * A reindeer's winter coat, painted by where on the animal the hide is (metres: y from the hooves, z towards the
 * nose): a cream ruff down the neck and chest, a cream rump and tail, a white muzzle and socks, and the back, head
 * and legs left grey-brown. Then the night: a little snow on the back, the sky caught in the long hair at the
 * edges, and enough of its own colour kept in the dark that cream still reads as cream. The antlers are of the same
 * shape (`aBone`) and are left bone: smoother than hide, and seen against the sky.
 */
const WINTER = /* glsl */ `
  #include <emissivemap_fragment>
  if (vBone > 0.5) {
    diffuseColor.rgb = ${glsl(BONE)};
    roughnessFactor = 0.75;
    totalEmissiveRadiance = ${glsl(BONE_GLOW)};
  } else {
    vec3 toEye = normalize(vViewPosition);
    float facing = clamp(dot(normal, toEye), 0.0, 1.0);
    vec3 up = inverseTransformDirection(normal, viewMatrix);
    float tall = vBody.y;
    float along = vBody.z;
    float head = smoothstep(0.58, 0.66, along) * smoothstep(1.05, 1.15, tall);
    float ruff = smoothstep(0.16, 0.34, along + (tall - 0.9) * 0.25) * smoothstep(0.6, 0.78, tall) * (1.0 - head);
    float rump = smoothstep(-0.58, -0.76, along - (tall - 0.9) * 0.2) * smoothstep(0.55, 0.72, tall);
    float belly = smoothstep(0.74, 0.62, tall) * smoothstep(0.5, 0.6, tall) * step(abs(along + 0.1), 0.3);
    float muzzle = smoothstep(0.86, 0.93, along) * step(1.1, tall);
    float socks = smoothstep(0.24, 0.1, tall);
    vec3 hide = mix(diffuseColor.rgb * 1.15, diffuseColor.rgb * 0.7 + vec3(0.2, 0.185, 0.165), uPale * 0.7);
    vec3 cream = mix(vec3(0.74, 0.66, 0.52), vec3(0.85, 0.81, 0.7), uPale);
    hide = mix(hide, cream, max(max(ruff, rump), belly * 0.6) * 0.92);
    hide = mix(hide, vec3(0.93, 0.92, 0.88), max(muzzle, socks) * 0.9);
    diffuseColor.rgb = hide;
    float fleck = fract(sin(dot(floor(vMapUv * 900.0), vec2(12.9898, 78.233))) * 43758.5453);
    float dust = smoothstep(0.6, 0.97, up.y) * uSnow * (0.2 + 0.8 * fleck * fleck);
    diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.8, 0.86, 0.94), dust);
    float rim = pow(1.0 - facing, 2.5) * (0.35 + 0.65 * smoothstep(-0.4, 0.6, up.y));
    totalEmissiveRadiance += (diffuseColor.rgb * 0.7 + 0.04) * (vec3(0.2, 0.26, 0.36) + uAuroraTint * 0.5) * rim;
    totalEmissiveRadiance += diffuseColor.rgb * (vec3(0.2, 0.205, 0.215) + uAuroraTint * 0.08) * (0.6 + 0.4 * up.y);
  }
`

function winterCoat(from: THREE.MeshStandardMaterial, look: Look): THREE.MeshStandardMaterial {
  const material = from.clone()
  material.roughness = 0.92
  material.metalness = 0
  const [uPale, uSnow] = [{ value: look.pale }, { value: look.snow }]
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, { uPale, uSnow, uAuroraTint: worldUniforms.uAuroraTint })
    shader.vertexShader = shader.vertexShader.replace('#include <common>', '#include <common>\nattribute float aBone;\nvarying vec3 vBody;\nvarying float vBone;').replace('#include <begin_vertex>', WHERE)
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform float uPale;\nuniform float uSnow;\nuniform vec3 uAuroraTint;\nvarying vec3 vBody;\nvarying float vBone;')
      .replace('#include <emissivemap_fragment>', WINTER)
  }
  return material
}

const [LEFT, RIGHT, AT, TIE] = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3(), new THREE.Matrix4()]

/** Where the model's own antlers leave its head, right and left, in the world as the model stands now */
function roots(mesh: THREE.SkinnedMesh): boolean {
  const position = mesh.geometry.attributes.position
  const lowest = antlerVertices(mesh.geometry).map((side) => side.reduce((low, i) => (low < 0 || position.getY(i) < position.getY(low) ? i : low), -1))
  if (lowest[0] < 0 || lowest[1] < 0) return false
  mesh.localToWorld(mesh.getVertexPosition(lowest[0], RIGHT))
  mesh.localToWorld(mesh.getVertexPosition(lowest[1], LEFT))
  return true
}

/**
 * The animal's antlers, grown where the model's stood and said in the skin's own space as it was bound, for bone
 * number `bone` (its skull) to carry. The model must be standing unmoved and unscaled.
 */
function crown(mesh: THREE.SkinnedMesh, skull: THREE.Object3D, bone: number, look: Look): THREE.BufferGeometry | null {
  if (bone < 0 || !roots(mesh)) return null
  const pair = antlers(look.antlers, RIGHT.distanceTo(LEFT) / 2)
  if (!pair) return null
  // Set a little into the head, so no gap shows under them
  AT.copy(RIGHT).add(LEFT).multiplyScalar(0.5)
  // Undoes what the skull alone does to a point of the skin on its way into the world
  TIE.copy(mesh.matrixWorld).multiply(mesh.bindMatrixInverse).multiply(skull.matrixWorld).multiply(mesh.skeleton.boneInverses[bone]).multiply(mesh.bindMatrix).invert()
  return pair.translate(AT.x, AT.y - 0.02, AT.z).applyMatrix4(TIE)
}

/** What was made for one animal and has to be thrown away with it */
export type Dressed = { materials: THREE.Material[]; geometries: THREE.BufferGeometry[] }

/** Gives one animal its own antlers, of a piece with its skin, and its winter coat, and lets it throw a shadow */
export function dress(root: THREE.Object3D, look: Look, skull: THREE.Object3D | undefined): Dressed {
  const made: Dressed = { materials: [], geometries: [] }
  const meshes: THREE.SkinnedMesh[] = []
  root.traverse((o) => {
    if ((o as THREE.SkinnedMesh).isSkinnedMesh) meshes.push(o as THREE.SkinnedMesh)
  })
  for (const mesh of meshes) {
    const bone = skull ? mesh.skeleton.bones.indexOf(skull as THREE.Bone) : -1
    const [bare, pair] = [antlered(mesh.geometry, 0), skull ? crown(mesh, skull, bone, look) : null]
    mesh.geometry = crowned(bare, pair, bone)
    bare.dispose()
    pair?.dispose()
    mesh.material = winterCoat(mesh.material as THREE.MeshStandardMaterial, look)
    mesh.castShadow = true
    mesh.receiveShadow = true
    made.geometries.push(mesh.geometry)
    made.materials.push(mesh.material)
  }
  return made
}

export function undress(made: Dressed) {
  for (const material of made.materials) material.dispose()
  for (const geometry of made.geometries) geometry.dispose()
}

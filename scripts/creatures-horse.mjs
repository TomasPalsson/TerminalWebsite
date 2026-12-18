/**
 * What the draft horse needs before it is baked. The download is a pair in harness sharing one skeleton that stands
 * between them, each coat picked out of an atlas of eight by where its texture coordinates sit. One of the two is
 * kept and moved onto the skeleton, its meshes become two (coat and hair), the sculpted hair is thinned, and a
 * `stand` clip is written from the pose the skin was bound in, since the model only comes with a walk.
 */
import { compactPrimitive, joinPrimitives, simplifyPrimitive, weldPrimitive } from '@gltf-transform/functions'
import { MeshoptSimplifier } from 'meshoptimizer'
import * as THREE from 'three'

/** The right-hand horse stands this far from the skeleton, in the model's own units */
const ASIDE = 0.6
/** Old material names, by which of the two new ones takes over, and the share of triangles each mesh keeps */
const COAT = /lotest|fejresz|szemgolyo|pata/
const THIN = [
  [/soreny/, 0.42],
  [/labszor/, 0.5],
  [/farok/, 0.6],
]

/** Only the triangles of the horse on +x stay, moved so that it stands on the skeleton */
function keepOne(primitive) {
  const position = primitive.getAttribute('POSITION').clone()
  primitive.setAttribute('POSITION', position)
  const from = primitive.getIndices().getArray()
  const kept = []
  for (let i = 0; i < from.length; i += 3) {
    if (position.getElement(from[i], [])[0] > 0) kept.push(from[i], from[i + 1], from[i + 2])
  }
  primitive.setIndices(primitive.getIndices().clone().setArray(new Uint32Array(kept)))
  compactPrimitive(primitive)
  const moved = primitive.getAttribute('POSITION')
  for (let i = 0; i < moved.getCount(); i++) {
    const [x, y, z] = moved.getElement(i, [])
    moved.setElement(i, [x - ASIDE, y, z])
  }
}

/** Eyes and hooves are dark whichever coat the atlas is turned to: a shade on every vertex, multiplied in */
const SHADES = [
  [/szemgolyo/, 0.03],
  [/pata/, 0.2],
]

function shade(doc, primitive, name) {
  const value = Math.round(255 * (SHADES.find(([like]) => like.test(name))?.[1] ?? 1))
  const count = primitive.getAttribute('POSITION').getCount()
  const colour = doc.createAccessor().setType('VEC3').setNormalized(true).setArray(new Uint8Array(count * 3).fill(value)).setBuffer(doc.getRoot().listBuffers()[0])
  primitive.setAttribute('COLOR_0', colour)
}

/** Where a joint stood when the skin was bound to it: the inverse of what the skin remembers */
function boundPose(skin) {
  const inverse = skin.getInverseBindMatrices()
  return new Map(skin.listJoints().map((joint, i) => [joint, new THREE.Matrix4().fromArray(inverse.getElement(i, [])).invert()]))
}

/** A clip that holds every joint the walk moves where the bind pose has it: the horse standing square */
function standClip(doc, skin, walk) {
  const bound = boundPose(skin)
  const buffer = doc.getRoot().listBuffers()[0]
  const times = doc.createAccessor().setType('SCALAR').setArray(new Float32Array([0, 1])).setBuffer(buffer)
  const stand = doc.createAnimation('stand')
  const [at, turn, size] = [new THREE.Vector3(), new THREE.Quaternion(), new THREE.Vector3()]
  const turning = walk.listChannels().filter((channel) => channel.getTargetPath() === 'rotation')
  const turned = new Set(turning.map((channel) => channel.getTargetNode()))
  for (const channel of turning) {
    const joint = channel.getTargetNode()
    if (!bound.has(joint)) continue
    // A parent the walk leaves alone (the root) is where the file has it, which need not be where it was bound
    const parent = joint.getParentNode()
    const above = turned.has(parent) ? bound.get(parent) : new THREE.Matrix4().fromArray(parent.getWorldMatrix())
    above.clone().invert().multiply(bound.get(joint)).decompose(at, turn, size)
    const values = doc.createAccessor().setType('VEC4').setArray(new Float32Array([...turn.toArray(), ...turn.toArray()])).setBuffer(buffer)
    const sampler = doc.createAnimationSampler().setInput(times).setOutput(values).setInterpolation('LINEAR')
    stand.addSampler(sampler).addChannel(doc.createAnimationChannel().setTargetNode(joint).setTargetPath('rotation').setSampler(sampler))
  }
}

export async function oneDraftHorse(doc) {
  const root = doc.getRoot()
  const scene = root.getDefaultScene() ?? root.listScenes()[0]
  const skin = root.listSkins()[0]
  const old = root.listMaterials()
  const paint = (name, like) => doc.createMaterial(name).setBaseColorTexture(old.find((m) => like.test(m.getName())).getBaseColorTexture()).setRoughnessFactor(0.85).setMetallicFactor(0)
  const [coat, hair] = [paint('coat', /lotest/), paint('hair', /soreny/)]
  const groups = new Map([[coat, []], [hair, []]])
  for (const node of root.listNodes()) {
    const mesh = node.getMesh()
    if (!mesh || !node.getSkin()) continue
    for (const primitive of mesh.listPrimitives()) {
      const name = primitive.getMaterial().getName()
      keepOne(primitive)
      shade(doc, primitive, name)
      const share = THIN.find(([like]) => like.test(name))?.[1]
      if (share) {
        weldPrimitive(primitive)
        simplifyPrimitive(primitive, { simplifier: MeshoptSimplifier, ratio: share, error: 0.004 })
      }
      groups.get(COAT.test(name) ? coat : hair).push(primitive)
    }
    node.setMesh(null)
  }
  // One mesh of two parts, on a node of its own: a skinned mesh is placed by its bones, not by its node
  const mesh = doc.createMesh('horse')
  for (const [material, primitives] of groups) {
    for (const primitive of primitives) primitive.setMaterial(material)
    mesh.addPrimitive(joinPrimitives(primitives))
  }
  scene.addChild(doc.createNode('horse').setMesh(mesh).setSkin(skin))
  const walk = root.listAnimations()[0].setName('walk')
  standClip(doc, skin, walk)
}

import { useGLTF } from '@react-three/drei'
import * as THREE from 'three'
import { versioned } from '../../../../utils/assetVersions'
import { keep } from '../strike'
import { makeLine } from './line'

/**
 * The animals and props fetched for the world: see scripts/creatures.mjs for where each comes from and how it is baked.
 * The order is the order they are downloaded in (see `line` below): first what is seen from the cabin door (the cabin's
 * own things, the horses straight ahead, the wood, the farm's animals), then the fox and the shore, last what lives
 * far off or out at sea. A place shows nothing until every model it uses has come, so those stand together: the wood
 * needs its rocks, stumps and both owls, the birds all three of theirs, the pier its boat, the whale its ducks. A new
 * one belongs where it is first seen from; at the end is always safe.
 */
export const CREATURES = [
  // Seen from the door (AT_THE_DOOR counts these)
  'camp', 'horse', 'rocks', 'stump', 'owl', 'owlFlying', 'sheep', 'dog', 'cat', 'raven', 'gull', 'gullStanding',
  // Near, but not at first sight
  'fox', 'ptarmigan', 'pier', 'rowboat',
  // Far off
  'seal', 'eider', 'whale', 'reindeer', 'puffin', 'fishingBoat', 'swan', 'eagle',
] as const
export type CreatureName = (typeof CREATURES)[number]

/** The one address a model is known by, to the download and to whoever uses it: the cache is kept by it */
export const fileOf = (name: CreatureName) => versioned(`/models/world/${name}.glb`)

/** How many of the list are wanted the moment the door opens: everything down to the birds. They are fetched together */
const AT_THE_DOOR = 12
/** Downloads on the wire at once after those: enough to keep it busy, few enough to stay out of the way */
const AT_A_TIME = 4
/** Longest (ms) one download holds its place before the next is let through beside it */
const PATIENCE = 8000

/**
 * `useGLTF` by another name. Asked outside a component it does what it does inside one: hands the model over, or
 * throws the promise of it. That promise is the only way to learn that a download started with `preload` is done.
 */
const ask: (path: string, draco: boolean) => unknown = useGLTF

/** Starts one download and says when it has come (or failed: the place that wanted it is told so by `useGLTF`) */
function fetched(name: CreatureName): Promise<unknown> {
  const file = fileOf(name)
  useGLTF.preload(file, false)
  try {
    ask(file, false)
    return Promise.resolve()
  } catch (pending) {
    return pending instanceof Promise ? pending : Promise.resolve()
  }
}

const line = makeLine(CREATURES, fetched, { first: AT_THE_DOOR, width: AT_A_TIME, patience: PATIENCE })

/**
 * The baked model. Draco is off so no decoder is fetched from a CDN; meshopt ships with drei. A place waits (in its
 * own Suspense) first for its model's turn in the line, then for the download. Where no line was begun (a place
 * drawn by itself, as scripts/recheck/piece.mjs does) the model is fetched at once.
 */
export function useCreature(name: CreatureName) {
  const turn = line.turnOf(name)
  // The way useGLTF itself says "not yet"
  if (turn) throw turn
  const model = useGLTF(fileOf(name), false)
  // Cached for the next visit, so it stays on the graphics card when the world is taken down
  keep(model.scene)
  return model
}

/** Starts the downloads before anybody walks out of the door: in the order of `CREATURES`, the far ones a few at a time */
export const preloadCreatures = () => line.begin()

/** Every mesh under a root, in the order they were made */
export function meshesOf(root: THREE.Object3D): THREE.Mesh[] {
  const found: THREE.Mesh[] = []
  root.traverse((o) => {
    if ((o as THREE.Mesh).isMesh) found.push(o as THREE.Mesh)
  })
  return found
}

/**
 * A still mesh as plain numbers in metres. Baked models keep their positions as small integers with the size on the
 * node, which is right for drawing and wrong for anything that wants to move vertices about.
 */
export function plainGeometry(mesh: THREE.Mesh): THREE.BufferGeometry {
  mesh.updateWorldMatrix(true, false)
  const from = mesh.geometry
  const plain = new THREE.BufferGeometry()
  for (const [name, attribute] of Object.entries(from.attributes)) {
    const a = attribute as THREE.BufferAttribute
    const values = new Float32Array(a.count * a.itemSize)
    for (let i = 0; i < a.count; i++) for (let k = 0; k < a.itemSize; k++) values[i * a.itemSize + k] = a.getComponent(i, k)
    plain.setAttribute(name, new THREE.BufferAttribute(values, a.itemSize))
  }
  if (from.index) plain.setIndex(Array.from(from.index.array))
  plain.applyMatrix4(mesh.matrixWorld)
  plain.computeBoundingBox()
  plain.computeBoundingSphere()
  return plain
}

/**
 * A copy of a model's material that the night cannot swallow: besides what the moon and the lamps give it, it glows
 * faintly with its own colours, as fur and feathers do against snow that throws the sky's light back up.
 */
export function snowLit(material: THREE.Material, strength = 0.2): THREE.MeshStandardMaterial {
  const lit = (material as THREE.MeshStandardMaterial).clone()
  lit.emissiveMap = lit.map
  lit.emissive = new THREE.Color('#9db4cc')
  lit.emissiveIntensity = strength
  return lit
}

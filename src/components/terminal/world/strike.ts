import * as THREE from 'three'

/**
 * Striking the set. React Three Fiber frees only what was written as an element of its own (`<boxGeometry />`): a
 * shape handed to a mesh as a prop, anything inside a `<primitive>`, and every picture on a material stay on the
 * graphics card when the mesh is put away. So when the world is taken down, everything still standing on the stage
 * is freed here in one sweep, and a place only has to free what it keeps off the stage (render targets, spares).
 *
 * Materials are left alone: they hold nothing on the card but a share in a shader, and the shaders are wanted again
 * the next time somebody goes out.
 */

/** What was downloaded and is cached for the next visit: freeing it would only send it to the card again */
const lasting = new WeakSet<object>()

type Slot = { value?: unknown } | undefined
const isTexture = (thing: unknown): thing is THREE.Texture => (thing as THREE.Texture | null)?.isTexture === true

/** The pictures a material shows: on itself, and among a shader's uniforms */
export function texturesOf(material: THREE.Material): THREE.Texture[] {
  const found = Object.values(material).filter(isTexture)
  const uniforms = (material as THREE.ShaderMaterial).uniforms as Record<string, Slot> | undefined
  for (const slot of Object.values(uniforms ?? {})) found.push(...[slot?.value].flat().filter(isTexture))
  return found
}

const materialsOf = (object: THREE.Object3D): THREE.Material[] => [(object as THREE.Mesh).material ?? []].flat()

/** Marks a downloaded model or picture as staying: its shapes and pictures outlive the visit */
export function keep<T extends THREE.Object3D | THREE.Texture | THREE.Texture[]>(asset: T): T {
  if (Array.isArray(asset) || isTexture(asset)) {
    for (const texture of [asset].flat()) lasting.add(texture)
    return asset
  }
  if (lasting.has(asset)) return asset
  lasting.add(asset)
  asset.traverse((object) => {
    const { geometry } = object as THREE.Mesh
    if (geometry) lasting.add(geometry)
    for (const material of materialsOf(object)) texturesOf(material).forEach((texture) => lasting.add(texture))
  })
  return asset
}

/** Frees everything under `root` that the graphics card holds for it, except what is kept. Returns how much. */
export function strike(root: THREE.Object3D): number {
  const done = new Set<object>()
  const free = (thing: { dispose: () => void; isRenderTargetTexture?: boolean } | null | undefined) => {
    // What a render target is drawn into goes with the target, whose maker frees it
    if (!thing || thing.isRenderTargetTexture || lasting.has(thing) || done.has(thing)) return
    done.add(thing)
    thing.dispose()
  }
  root.traverse((object) => {
    free((object as THREE.Mesh).geometry)
    for (const material of materialsOf(object)) texturesOf(material).forEach(free)
    // The bones of a skinned copy are sent to the card as a picture of their own
    free((object as THREE.SkinnedMesh).skeleton)
    // And every copy of an instanced mesh has its place in a buffer that belongs to the mesh, not to its shape
    if ((object as THREE.InstancedMesh).isInstancedMesh) free(object as THREE.InstancedMesh)
  })
  return done.size
}

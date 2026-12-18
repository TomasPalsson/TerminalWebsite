import type * as THREE from 'three'

/**
 * One body giving way to another: a bird that sits is a scan, the same bird flying is a model with bones, and
 * swapping them between two frames shows. Here each is thinned out dot by dot (no sorting, depth still written)
 * while the other fills in.
 */

/** Lets a material be shown in part. At full opacity it is drawn whole, as before. */
export function thinnable<T extends THREE.Material>(material: T): T {
  material.alphaHash = true
  return material
}

/** Shows `share` (0..1) of an object drawn with these materials, which must be its own and `thinnable` */
export function show(object: THREE.Object3D, materials: readonly THREE.Material[], share: number) {
  object.visible = share > 0.02
  for (const material of materials) material.opacity = Math.min(1, Math.max(0, share))
}

const smooth = (k: number) => {
  const t = Math.min(1, Math.max(0, k))
  return t * t * (3 - 2 * t)
}

/**
 * How much of the one that goes and of the one that comes is shown, `k` of the way through the swap (0..1). The
 * newcomer is most of the way there before the other has thinned much, so there is never a hole where the bird was.
 */
export function handOver(k: number, out: [number, number] = [0, 0]): [number, number] {
  out[0] = 1 - smooth((k - 0.35) / 0.65)
  out[1] = smooth(k / 0.65)
  return out
}

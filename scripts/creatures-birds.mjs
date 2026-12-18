/**
 * What the museum birds need before they are baked. The Carnegie Museum's scans are of mounted birds: the owl grips a
 * carved stump on a base and the grouse stands on a mossy one. The mounts are cut away, so that each bird can sit on
 * something of the world's own. A mount that is a plate, and not level, is found with `planeOf` and `levelling`.
 */
import { compactPrimitive, transformMesh } from '@gltf-transform/functions'

/** Every mesh with its node's place written into its vertices, so that heights can be read straight off them */
export function flattenInPlace(doc) {
  for (const node of doc.getRoot().listNodes()) {
    if (node.getMesh()) transformMesh(node.getMesh(), node.getWorldMatrix())
  }
  for (const node of doc.getRoot().listNodes()) node.setMatrix([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1])
}

/** Only the triangles for whose middle `stays(x, y, z)` holds are kept */
export function cut(doc, stays) {
  for (const mesh of doc.getRoot().listMeshes()) {
    for (const primitive of mesh.listPrimitives()) {
      const position = primitive.getAttribute('POSITION')
      const from = primitive.getIndices().getArray()
      const kept = []
      const [a, b, c] = [[], [], []]
      for (let i = 0; i < from.length; i += 3) {
        position.getElement(from[i], a)
        position.getElement(from[i + 1], b)
        position.getElement(from[i + 2], c)
        if (stays((a[0] + b[0] + c[0]) / 3, (a[1] + b[1] + c[1]) / 3, (a[2] + b[2] + c[2]) / 3)) kept.push(from[i], from[i + 1], from[i + 2])
      }
      primitive.setIndices(primitive.getIndices().clone().setArray(new Uint32Array(kept)))
      compactPrimitive(primitive)
    }
  }
}

/** The owl without its stump: what is under the toes goes, and the tail, which hangs lower behind it, stays */
export function owlOffItsStump(doc) {
  flattenInPlace(doc)
  cut(doc, (x, y, z) => y > -0.02 || (z < -0.045 && y > -0.135))
}

/** The grouse without its mossy stump: everything under the toes goes, and the tail, which hangs lower behind, stays */
export function grouseOffItsStump(doc) {
  flattenInPlace(doc)
  cut(doc, (x, y) => y > -0.105 || (x < -0.085 && y > -0.122))
}

/** The plane that best fits a cloud of points: a point on it and its normal, by the smallest spread */
export function planeOf(points) {
  const mid = [0, 1, 2].map((k) => points.reduce((sum, p) => sum + p[k], 0) / points.length)
  // The plate is nearly level, so height as a function of x and z is fitted: y = p x + q z
  let [xx, xz, zz, xy, zy] = [0, 0, 0, 0, 0]
  for (const p of points) {
    const [x, y, z] = [p[0] - mid[0], p[1] - mid[1], p[2] - mid[2]]
    xx += x * x
    xz += x * z
    zz += z * z
    xy += x * y
    zy += z * y
  }
  const det = xx * zz - xz * xz
  const [p, q] = [(xy * zz - zy * xz) / det, (zy * xx - xy * xz) / det]
  const length = Math.hypot(p, 1, q)
  return { mid, normal: [-p / length, 1 / length, -q / length] }
}

/** The matrix that turns unit vector `n` (near +y) to +y, about the axis that lies across both */
export function levelling(n) {
  const axis = [n[2], 0, -n[0]]
  const sin = Math.hypot(axis[0], axis[2])
  if (sin < 1e-6) return [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]
  const [x, z, c, t] = [axis[0] / sin, axis[2] / sin, n[1], 1 - n[1]]
  return [t * x * x + c, -sin * z, t * x * z, 0, sin * z, c, -sin * x, 0, t * x * z, sin * x, t * z * z + c, 0, 0, 0, 0, 1]
}

/**
 * What the museum birds need before they are baked. The Carnegie Museum's scans are of mounted birds: the owl grips a
 * carved stump on a base, the gull stands on a wooden plate, and the gull's scan is not level. The mounts are cut
 * away, so that each bird can sit on something of the world's own.
 */
import { compactPrimitive, transformMesh } from '@gltf-transform/functions'

/** Every mesh with its node's place written into its vertices, so that heights can be read straight off them */
function flattenInPlace(doc) {
  for (const node of doc.getRoot().listNodes()) {
    if (node.getMesh()) transformMesh(node.getMesh(), node.getWorldMatrix())
  }
  for (const node of doc.getRoot().listNodes()) node.setMatrix([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1])
}

/** Only the triangles for whose middle `stays(x, y, z)` holds are kept */
function cut(doc, stays) {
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

/** The plane that best fits a cloud of points: a point on it and its normal, by the smallest spread */
function planeOf(points) {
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
function levelling(n) {
  const axis = [n[2], 0, -n[0]]
  const sin = Math.hypot(axis[0], axis[2])
  if (sin < 1e-6) return [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]
  const [x, z, c, t] = [axis[0] / sin, axis[2] / sin, n[1], 1 - n[1]]
  return [t * x * x + c, -sin * z, t * x * z, 0, sin * z, c, -sin * x, 0, t * x * z, sin * x, t * z * z + c, 0, 0, 0, 0, 1]
}

/** The gull without its plate, stood upright: the plate is found by fitting a plane through the lowest of the scan */
export function gullOffItsPlate(doc) {
  flattenInPlace(doc)
  const low = []
  const v = []
  for (const mesh of doc.getRoot().listMeshes()) {
    for (const primitive of mesh.listPrimitives()) {
      const position = primitive.getAttribute('POSITION')
      // Further out than the feet reach, there is only plate
      for (let i = 0; i < position.getCount(); i++) if (position.getElement(i, v)[1] < -0.14) low.push([...v])
    }
  }
  const { mid, normal } = planeOf(low)
  const above = (x, y, z) => (x - mid[0]) * normal[0] + (y - mid[1]) * normal[1] + (z - mid[2]) * normal[2]
  // The plate is a centimetre and a half thick; the webs of the feet lie on it and go with it
  cut(doc, (x, y, z) => above(x, y, z) > 0.012)
  for (const mesh of doc.getRoot().listMeshes()) transformMesh(mesh, levelling(normal))
}

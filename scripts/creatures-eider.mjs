/**
 * What the museum's eider needs before it is baked. The mount stands askew on a tray of sand with driftwood on it,
 * and the scan is not level. The tray is found and cut away with the legs, since the duck is only ever seen afloat,
 * and the bird is turned until its bill points to +z.
 */
import { transformMesh } from '@gltf-transform/functions'
import { cut, flattenInPlace, levelling, planeOf } from './creatures-birds.mjs'

/** A repeatable stream of numbers in 0..1, so that two bakes give the same file */
function dice(seed) {
  let s = seed
  return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296)
}

/** Every vertex of the document as [x, y, z] */
function pointsOf(doc) {
  const points = []
  const v = []
  for (const mesh of doc.getRoot().listMeshes()) {
    for (const primitive of mesh.listPrimitives()) {
      const position = primitive.getAttribute('POSITION')
      for (let i = 0; i < position.getCount(); i++) points.push([...position.getElement(i, v)])
    }
  }
  return points
}

/** The plane through three points, its normal turned upward; null when they lie in a line */
function through(a, b, c) {
  const [u, w] = [[b[0] - a[0], b[1] - a[1], b[2] - a[2]], [c[0] - a[0], c[1] - a[1], c[2] - a[2]]]
  const n = [u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]]
  const length = Math.hypot(...n)
  if (length < 1e-9) return null
  const sign = n[1] < 0 ? -1 : 1
  return { mid: a, normal: n.map((k) => (k * sign) / length) }
}

const above = (plane, p) => (p[0] - plane.mid[0]) * plane.normal[0] + (p[1] - plane.mid[1]) * plane.normal[1] + (p[2] - plane.mid[2]) * plane.normal[2]

/** The flat thing most of the scan lies on: the plane that the most points are within `slack` of, then fitted to those */
export function trayOf(points, slack = 0.008, tries = 400) {
  const random = dice(7)
  const some = points.filter((_, i) => i % 7 === 0)
  const pick = () => some[Math.floor(random() * some.length)]
  let best = null
  let most = -1
  for (let k = 0; k < tries; k++) {
    const plane = through(pick(), pick(), pick())
    // A tray is nearly level: steeper planes are the bird's flanks
    if (!plane || plane.normal[1] < 0.8) continue
    const on = some.reduce((n, p) => n + (Math.abs(above(plane, p)) < slack ? 1 : 0), 0)
    if (on > most) [best, most] = [plane, on]
  }
  return planeOf(points.filter((p) => Math.abs(above(best, p)) < slack))
}

/** Radians about y that bring the bird's length onto z with its head, the highest of it, at +z */
export function headingOf(points) {
  const mid = [0, 2].map((k) => points.reduce((sum, p) => sum + p[k], 0) / points.length)
  let [xx, xz, zz] = [0, 0, 0]
  for (const p of points) {
    const [x, z] = [p[0] - mid[0], p[2] - mid[1]]
    xx += x * x
    xz += x * z
    zz += z * z
  }
  // The direction the points are spread furthest along
  const along = 0.5 * Math.atan2(2 * xz, zz - xx)
  const top = points.reduce((a, b) => (b[1] > a[1] ? b : a))
  const ahead = (top[0] - mid[0]) * Math.sin(along) + (top[2] - mid[1]) * Math.cos(along)
  return ahead > 0 ? along : along + Math.PI
}

/** How far below the crown the cut is made, in the scan's own metres: over the legs, just above the lowest of the belly */
const DRAUGHT = 0.26
/** The mount stands tall with its tail down; afloat a duck lies level, so it is tipped forward by this, radians */
const TIP = 0.16
/** Nothing of the bird is further than this from its middle line */
const HALF_BEAM = 0.125

/** The eider without its tray and legs, level, bill to +z */
export function eiderOffItsTray(doc) {
  flattenInPlace(doc)
  const tray = trayOf(pointsOf(doc))
  const turn = (matrix) => doc.getRoot().listMeshes().forEach((mesh) => transformMesh(mesh, matrix))
  const yaw = (a) => turn([Math.cos(a), 0, -Math.sin(a), 0, 0, 1, 0, 0, Math.sin(a), 0, Math.cos(a), 0, 0, 0, 0, 1])
  turn(levelling(tray.normal))
  // Level now, the sand lies at one height
  const floor = tray.mid[0] * tray.normal[0] + tray.mid[1] * tray.normal[1] + tray.mid[2] * tray.normal[2]
  cut(doc, (x, y) => y > floor + 0.05)
  yaw(-headingOf(pointsOf(doc)))
  turn([1, 0, 0, 0, 0, Math.cos(TIP), Math.sin(TIP), 0, 0, -Math.sin(TIP), Math.cos(TIP), 0, 0, 0, 0, 1])
  const crown = pointsOf(doc).reduce((high, p) => Math.max(high, p[1]), -Infinity)
  cut(doc, (x, y) => y > crown - DRAUGHT)
  // Once more, now that nothing but bird is left to go by
  yaw(-headingOf(pointsOf(doc)))
  // A chip of driftwood still stands beside it
  const middle = pointsOf(doc).reduce((sum, p, _, all) => sum + p[0] / all.length, 0)
  cut(doc, (x) => Math.abs(x - middle) < HALF_BEAM)
}

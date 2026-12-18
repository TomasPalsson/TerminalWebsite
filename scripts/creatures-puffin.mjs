/**
 * What the puffin needs before it is baked. The scan is of a mounted bird on a painted rock, unwrapped onto two
 * pictures. The rock is cut away, so that it can stand at a burrow of the world's own, and the two pictures are laid
 * side by side as one, so that a whole colony is one draw call.
 */
import sharp from 'sharp'
import { compactPrimitive } from '@gltf-transform/functions'
import { flattenInPlace } from './creatures-birds.mjs'

/** Both pictures as one, the first on the left; every vertex is told where its half went */
async function onOnePicture(doc) {
  const materials = doc.getRoot().listMaterials().filter((m) => m.getBaseColorTexture())
  if (materials.length !== 2) throw new Error(`puffin: expected two pictures, found ${materials.length}`)
  const [left, right] = materials.map((m) => m.getBaseColorTexture())
  const side = 1024
  const halves = await Promise.all([left, right].map((t) => sharp(Buffer.from(t.getImage())).resize(side, side).toBuffer()))
  const both = await sharp({ create: { width: side * 2, height: side, channels: 3, background: '#000000' } })
    .composite(halves.map((input, k) => ({ input, left: k * side, top: 0 })))
    .png()
    .toBuffer()
  for (const mesh of doc.getRoot().listMeshes()) {
    for (const primitive of mesh.listPrimitives()) {
      const uv = primitive.getAttribute('TEXCOORD_0')
      const shift = primitive.getMaterial() === materials[1] ? 0.5 : 0
      const at = []
      for (let i = 0; i < uv.getCount(); i++) {
        uv.getElement(i, at)
        uv.setElement(i, [shift + Math.min(1, Math.max(0, at[0])) / 2, at[1]])
      }
      primitive.setMaterial(materials[0])
    }
  }
  left.setImage(both).setMimeType('image/png')
}

/** Below this (in the scan's own units, about 7 cm each) the mount is rock but for the webs and the tail */
const ROCK_TOP = -6.47

/** Only the triangles `stays(middle, colour at the middle)` holds for are kept; the colour is read off the one picture */
async function cutByColour(doc, picture, stays) {
  const { data, info } = await sharp(Buffer.from(picture.getImage())).removeAlpha().raw().toBuffer({ resolveWithObject: true })
  const colourAt = (u, v) => {
    const k = (Math.min(info.height - 1, Math.floor(v * info.height)) * info.width + Math.min(info.width - 1, Math.floor(u * info.width))) * 3
    return [data[k], data[k + 1], data[k + 2]]
  }
  for (const mesh of doc.getRoot().listMeshes()) {
    for (const primitive of mesh.listPrimitives()) {
      const [position, uv] = [primitive.getAttribute('POSITION'), primitive.getAttribute('TEXCOORD_0')]
      const from = primitive.getIndices().getArray()
      const kept = []
      for (let i = 0; i < from.length; i += 3) {
        const corners = [0, 1, 2].map((k) => [...position.getElement(from[i + k], []), ...uv.getElement(from[i + k], [])])
        const middle = [0, 1, 2, 3, 4].map((k) => (corners[0][k] + corners[1][k] + corners[2][k]) / 3)
        if (stays(middle, colourAt(middle[3], middle[4]))) kept.push(from[i], from[i + 1], from[i + 2])
      }
      primitive.setIndices(primitive.getIndices().clone().setArray(new Uint32Array(kept)))
      compactPrimitive(primitive)
    }
  }
}

/** The orange of a puffin's legs and webs, which nothing on the painted rock comes near */
const orange = ([r, g, b]) => r > 90 && r > g * 1.35 && r > b * 1.7

/** The black of its tail feathers; the rock is paler */
const dark = ([r, g, b]) => r + g + b < 120

/** The puffin without its rock: down by its feet only what is orange stays, and the tail, which hangs lower behind */
export async function puffinOffItsRock(doc) {
  flattenInPlace(doc)
  await onOnePicture(doc)
  const picture = doc.getRoot().listMaterials()[0].getBaseColorTexture()
  await cutByColour(doc, picture, ([x, y], colour) => y > ROCK_TOP || orange(colour) || (x > 0.42 && y > -6.72 && dark(colour)))
}

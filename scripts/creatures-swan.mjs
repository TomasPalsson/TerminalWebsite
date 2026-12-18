/**
 * What the swan needs before it is baked. The Darwin Museum's scan is of a mounted Bewick's swan on a black, domed
 * plinth. The plinth is cut away at the webs, so that the bird can lie or stand on the lake's ice, and the orange
 * its bill was painted is turned to the yellow of a whooper's.
 */
import sharp from 'sharp'
import { cut, flattenInPlace } from './creatures-birds.mjs'

/** The top of the plinth's dome under the feet, in the scan's own millimetres */
const PLINTH_TOP = -142.5

/** The painted orange of the bill, which nothing else on the bird comes near */
const orange = (r, g, b) => r > 110 && r > g * 1.45 && r > b * 2.2

/** Every orange dot of the picture made yellow, as bright as it was */
async function yellowBill(texture) {
  const { data, info } = await sharp(Buffer.from(texture.getImage())).removeAlpha().raw().toBuffer({ resolveWithObject: true })
  for (let k = 0; k < data.length; k += 3) {
    if (!orange(data[k], data[k + 1], data[k + 2])) continue
    data[k + 1] = Math.min(255, Math.round(data[k] * 0.86))
    data[k + 2] = Math.round(data[k + 2] * 0.5)
  }
  texture.setImage(await sharp(data, { raw: info }).png().toBuffer()).setMimeType('image/png')
}

/** The swan without its plinth and with a whooper's bill */
export async function swanOffItsPlinth(doc) {
  flattenInPlace(doc)
  cut(doc, (x, y) => y > PLINTH_TOP)
  for (const material of doc.getRoot().listMaterials()) {
    const picture = material.getBaseColorTexture()
    if (picture) await yellowBill(picture)
  }
}

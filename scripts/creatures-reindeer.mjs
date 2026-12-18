/**
 * What the reindeer needs before it is baked. It was painted to be shown unlit; out in the night it has to take the
 * moon, the lamps and a shadow like everything else, so the mark that says "no light" comes off its material, and
 * with that its normals are kept.
 */
export function reindeerInTheLight(doc) {
  for (const material of doc.getRoot().listMaterials()) {
    material.setExtension('KHR_materials_unlit', null)
    material.setMetallicFactor(0).setRoughnessFactor(0.9)
  }
}

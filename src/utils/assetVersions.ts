import { ASSET_VERSION_TABLE } from './assetVersionTable'

/**
 * The address to ask for a baked file by. Models, recordings and textures are served as unchanging for a year under
 * names that stay the same, so each address carries a few letters made from the file's bytes
 * (scripts/asset-versions.mjs): a file baked anew gets a new address, and one that did not change stays cached.
 * A file the table does not know keeps its plain address.
 */
export function versioned(path: string, table: Record<string, string> = ASSET_VERSION_TABLE): string {
  const version = table[path]
  return version ? `${path}?v=${version}` : path
}

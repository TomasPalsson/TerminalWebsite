/**
 * Writes src/utils/assetVersionTable.ts: a few letters for each file the room and the world outside download, made from the
 * file's bytes. The site serves these files as unchanging for a year under names that never change, so each is asked
 * for as `name?v=<letters>` (src/utils/assetVersions.ts): bake a file anew and its address changes with it.
 *
 *   node scripts/asset-versions.mjs
 *
 * Run by `npm run build` (prebuild) and by every bake script when it has finished. A test
 * (src/utils/assetVersions.test.ts) fails while the table is behind the files.
 */
import { createHash } from 'node:crypto'
import { readFileSync, readdirSync, writeFileSync } from 'node:fs'
import { dirname } from 'node:path'
import { fileURLToPath } from 'node:url'

/** The folder this script lies in, or nothing where a test runner has put the file somewhere of its own */
const here = () => {
  try {
    return fileURLToPath(import.meta.url)
  } catch {
    return null
  }
}
const ROOT = here() ? dirname(dirname(here())) : process.cwd()
export const TABLE_FILE = 'src/utils/assetVersionTable.ts'

/** Folders under public/ and which of their files are versioned: the room's and the world's models, recordings, credits, both pieces of music and every texture */
export const VERSIONED = [
  ['models', /\.glb$/],
  ['models/world', /\.(glb|json)$/],
  ['audio/world', /\.(mp3|json)$/],
  ['audio', /\.mp3$/],
  ['textures', /\.webp$/],
]

/** The first letters of a file's SHA-256: enough to tell one baking from the next */
export const versionOf = (bytes) => createHash('sha256').update(bytes).digest('hex').slice(0, 10)

/** Every versioned file as [address on the site, version], in a steady order */
export function assetVersions(root = ROOT) {
  return VERSIONED.flatMap(([folder, wanted]) =>
    readdirSync(`${root}/public/${folder}`)
      .filter((file) => wanted.test(file))
      .sort()
      .map((file) => [`/${folder}/${file}`, versionOf(readFileSync(`${root}/public/${folder}/${file}`))])
  )
}

export const tableSource = (versions) =>
  `/** Written by scripts/asset-versions.mjs from the bytes of each file. Do not edit by hand: run the script. */\nexport const ASSET_VERSION_TABLE: Record<string, string> = {\n${versions.map(([path, version]) => `  '${path}': '${version}',\n`).join('')}}\n`

/** Brings the table up to date; says whether anything changed */
export function writeAssetVersions(root = ROOT) {
  const source = tableSource(assetVersions(root))
  let before = ''
  try {
    before = readFileSync(`${root}/${TABLE_FILE}`, 'utf8')
  } catch {
    before = ''
  }
  if (before !== source) writeFileSync(`${root}/${TABLE_FILE}`, source)
  return before !== source
}

if (process.argv[1] && here() === process.argv[1]) {
  console.log(writeAssetVersions() ? `${TABLE_FILE} rewritten` : `${TABLE_FILE} is up to date`)
}

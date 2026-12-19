import { describe, expect, it } from 'vitest'
import { readFileSync } from 'node:fs'
import { TABLE_FILE, VERSIONED, assetVersions, tableSource, versionOf } from '../../scripts/asset-versions.mjs'
import { ASSET_VERSION_TABLE } from './assetVersionTable'
import { versioned } from './assetVersions'

const FIX = 'run `node scripts/asset-versions.mjs`'

describe('versioned', () => {
  it('adds the version of a file it knows and leaves others alone', () => {
    expect(versioned('/a/b.glb', { '/a/b.glb': 'abc123' })).toBe('/a/b.glb?v=abc123')
    expect(versioned('/a/c.glb', { '/a/b.glb': 'abc123' })).toBe('/a/c.glb')
  })

  it('knows the files the room and the world ask for', () => {
    for (const path of ['/models/world/horse.glb', '/audio/world/wind.mp3', '/textures/scan-snow.webp', '/models/world/credits.json', '/audio/uti.mp3', '/models/sofa.glb', '/textures/floor-color.webp', '/textures/mountains.webp']) {
      expect(versioned(path), path).toMatch(/\?v=[0-9a-f]{10}$/)
    }
  })
})

describe('the table of versions', () => {
  const shipped = assetVersions() as [string, string][]

  it('changes with a single byte', () => {
    expect(versionOf(Buffer.from('ab'))).not.toBe(versionOf(Buffer.from('ac')))
    expect(versionOf(Buffer.from('ab'))).toMatch(/^[0-9a-f]{10}$/)
  })

  it('covers models, recordings, credits, music and textures', () => {
    expect(VERSIONED.length).toBe(5)
    for (const ending of ['.glb', '.mp3', '.webp', '.json']) expect(shipped.some(([path]) => path.endsWith(ending)), ending).toBe(true)
  })

  it(`has every shipped file with the version of its bytes as they are now (else ${FIX})`, () => {
    for (const [path, version] of shipped) expect(ASSET_VERSION_TABLE[path], `${path}: ${FIX}`).toBe(version)
  })

  it(`names no file that is gone (else ${FIX})`, () => {
    const paths = new Set(shipped.map(([path]) => path))
    for (const path of Object.keys(ASSET_VERSION_TABLE)) expect(paths.has(path), `${path}: ${FIX}`).toBe(true)
  })

  it('is the file the script would write', () => {
    expect(readFileSync(TABLE_FILE, 'utf8')).toBe(tableSource(shipped))
  })
})

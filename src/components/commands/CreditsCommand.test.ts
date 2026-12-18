import { existsSync, readdirSync, readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { creditLine, LISTS, readCredits, type Credit } from './CreditsCommand'

const answer = (body: unknown, ok = true) => (async () => ({ ok, json: async () => body })) as unknown as typeof fetch

describe('credits', () => {
  it('reads a list and drops entries without a title or an author', async () => {
    const list = [{ file: 'a.glb', title: 'A', author: 'B', licence: 'CC BY 4.0', url: 'https://example.com' }, { file: 'x' }, null]
    expect(await readCredits('/x', answer(list))).toEqual([list[0]])
  })

  it('answers with nothing when the list is missing, broken or not a list', async () => {
    expect(await readCredits('/x', answer([], false))).toEqual([])
    expect(await readCredits('/x', answer({ title: 'not a list' }))).toEqual([])
    const failing = (async () => {
      throw new Error('offline')
    }) as unknown as typeof fetch
    expect(await readCredits('/x', failing)).toEqual([])
  })

  it('names the work, its author and its licence in one line', () => {
    const c: Credit = { file: 'a.glb', title: 'Whale', author: 'Somebody', licence: 'CC BY 4.0', url: 'u', note: 'made longer' }
    expect(creditLine(c)).toBe('"Whale" by Somebody, CC BY 4.0 (made longer)')
  })

  it('has a complete entry for every model baked for the world', () => {
    const list: Credit[] = JSON.parse(readFileSync('public/models/world/credits.json', 'utf8'))
    expect(list.length).toBeGreaterThan(0)
    for (const c of list) {
      expect(existsSync(`public/models/world/${c.file}`), c.file).toBe(true)
      expect(c.title && c.author && c.url.startsWith('https://')).toBeTruthy()
      expect(c.licence).toMatch(/^(CC0|CC BY 4\.0|Public domain)$/)
    }
  })

  it('has a complete entry for every scan kept by hand', () => {
    const list: Credit[] = JSON.parse(readFileSync('public/models/world/credits-scans.json', 'utf8'))
    for (const c of list) {
      expect(existsSync(`public/${c.file}`), c.file).toBe(true)
      expect(c.title && c.author && c.url.startsWith('https://polyhaven.com/a/')).toBeTruthy()
      expect(c.licence).toBe('CC0')
    }
  })

  it('leaves no model or recording outside without a credit the command reads', () => {
    const credited = LISTS.flatMap(([, url]) => (JSON.parse(readFileSync(`public${url}`, 'utf8')) as Credit[]).map((c) => c.file.split('/').pop()))
    const shipped = [...readdirSync('public/models/world'), ...readdirSync('public/audio/world')].filter((f) => /\.(glb|mp3)$/.test(f))
    expect(shipped.filter((f) => !credited.includes(f))).toEqual([])
  })
})

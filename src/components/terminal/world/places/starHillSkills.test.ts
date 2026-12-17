import { describe, expect, it } from 'vitest'
import type { Profile } from '@/types/profile'
import { FALLBACK, categoriesOf, constellationsOf, shortLabel } from './starHillSkills'

const skill = (label: string, items: string, show?: ('cv' | 'website')[]) => ({ label: { en: label }, items: { en: items }, show })
const profileWith = (skills: ReturnType<typeof skill>[]) => ({ skills }) as unknown as Profile

describe('shortLabel', () => {
  it('cuts at an ampersand and shortens long names', () => {
    expect(shortLabel('Claude API & Agent SDK')).toBe('Claude API')
    expect(shortLabel('Amazon Elastic Kubernetes Service')).toHaveLength(15)
    expect(shortLabel('Rust')).toBe('Rust')
  })
})

describe('categoriesOf', () => {
  it('falls back to six while there is no profile', () => {
    expect(categoriesOf(null)).toEqual(FALLBACK)
    expect(FALLBACK).toHaveLength(6)
  })

  it('tops five categories up to six without repeating one', () => {
    const five = profileWith(['Languages', 'AI', 'Cloud', 'Web', 'Spoken'].map((l) => skill(l, 'A, B')))
    const labels = categoriesOf(five).map((c) => c.label)
    expect(labels).toHaveLength(6)
    expect(new Set(labels).size).toBe(6)
  })

  it('keeps at most eight and hides what the website hides', () => {
    const many = profileWith(Array.from({ length: 11 }, (_, i) => skill(`G${i}`, 'x')))
    expect(categoriesOf(many)).toHaveLength(8)
    const hidden = profileWith([...Array.from({ length: 6 }, (_, i) => skill(`G${i}`, 'x')), skill('Secret', 'y', ['cv'])])
    expect(categoriesOf(hidden).map((c) => c.label)).not.toContain('Secret')
  })
})

describe('constellationsOf', () => {
  it('gives every category its own figure, by name where it fits', () => {
    const list = constellationsOf(null)
    expect(new Set(list.map((c) => c.shape.key)).size).toBe(list.length)
    expect(list.find((c) => c.category === 'AI')?.shape.key).toBe('raven')
    expect(list.find((c) => c.category === 'Cloud')?.shape.key).toBe('cloud')
  })

  it('never has more skills than stars, and no duplicates', () => {
    const big = profileWith([skill('Cloud', 'AWS (A1, A2, A3, A4, A5, A6, A7, A8, A9, A10, a1)'), ...FALLBACK.slice(0, 5).map((c) => skill(c.label, c.items))])
    for (const c of constellationsOf(big)) {
      expect(c.skills.length).toBeLessThanOrEqual(c.shape.stars.length)
      expect(new Set(c.skills.map((s) => s.toLowerCase())).size).toBe(c.skills.length)
    }
  })
})

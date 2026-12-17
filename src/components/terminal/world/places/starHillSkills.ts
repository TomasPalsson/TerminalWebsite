import { visible } from '@/services/profile'
import type { Profile } from '@/types/profile'
import { skillBooks } from '../../exhibits'
import { SHAPES, type Shape } from './starHillShapes'

export type Constellation = {
  shape: Shape
  /** The profile's own word for the group, shown small under the figure's name */
  category: string
  /** One per star of the figure, in order; the figure may have more stars than skills */
  skills: string[]
}

type Category = { label: string; items: string }

/** Used while the profile loads, is missing, or has fewer than six groups */
export const FALLBACK: Category[] = [
  { label: 'Languages', items: 'Python, TypeScript, Rust, Dart/Flutter, Java, SQL' },
  { label: 'AI', items: 'Claude API & Agent SDK, Strands Agents, MCP, Bedrock, Textract' },
  { label: 'Cloud', items: 'AWS (Lambda, AgentCore, DynamoDB, S3), Terraform, SST' },
  { label: 'Web', items: 'React, Next.js, FastAPI' },
  { label: 'Tools', items: 'Git, Linux, Docker, Bash' },
  { label: 'Spoken', items: 'Icelandic (native), English (fluent)' },
]

export const MIN_CONSTELLATIONS = 6
export const MAX_CONSTELLATIONS = 8
const LONGEST_LABEL = 15

/** A skill as it fits beside a star: "Claude API & Agent SDK" becomes "Claude API" */
export function shortLabel(skill: string): string {
  const head = skill.split(/\s+&\s+/)[0].trim()
  return head.length > LONGEST_LABEL ? `${head.slice(0, LONGEST_LABEL - 1).trimEnd()}…` : head
}

/** The categories to draw: the profile's, topped up from the fallback to six, at most eight */
export function categoriesOf(profile: Profile | null): Category[] {
  const own = profile ? visible(profile.skills).map((s) => ({ label: s.label.en, items: s.items.en })).filter((c) => c.label && c.items) : []
  const have = new Set(own.map((c) => c.label.toLowerCase()))
  const extra = FALLBACK.filter((c) => !have.has(c.label.toLowerCase()))
  const all = own.length ? [...own, ...extra.slice(0, Math.max(0, MIN_CONSTELLATIONS - own.length))] : FALLBACK
  return all.slice(0, MAX_CONSTELLATIONS)
}

/** Gives each category the figure its name asks for, else the next one not taken */
export function constellationsOf(profile: Profile | null): Constellation[] {
  const taken = new Set<string>()
  const wanted = categoriesOf(profile).map((c) => SHAPES.find((s) => !taken.has(s.key) && s.hints.some((h) => c.label.toLowerCase().includes(h))) ?? null)
  wanted.forEach((s) => s && taken.add(s.key))
  return categoriesOf(profile).map((c, i) => {
    const shape = wanted[i] ?? SHAPES.find((s) => !taken.has(s.key)) ?? SHAPES[i % SHAPES.length]
    taken.add(shape.key)
    const seen = new Set<string>()
    const skills = skillBooks(c.items)
      .map(shortLabel)
      .filter((s) => s && !seen.has(s.toLowerCase()) && seen.add(s.toLowerCase()))
      .slice(0, shape.stars.length)
    return { shape, category: c.label, skills }
  })
}

import React from 'react'
import { versioned } from '../../utils/assetVersions'
import Command from './Command'

export type Credit = { file: string; title: string; author: string; licence: string; url: string; note?: string }

/**
 * One entry for each thing that is somebody else's work. The first and the last are written by scripts/bake-creatures.mjs
 * and scripts/bake-sounds.mjs; the scans are kept by hand (their bake scripts name the Poly Haven asset behind each file).
 */
export const LISTS: [string, string][] = [
  ['Models in the world outside', '/models/world/credits.json'],
  ['Scanned props and surfaces outside', '/models/world/credits-scans.json'],
  ['Recordings', '/audio/world/credits.json'],
]

/** A list that is missing or broken is an empty list: the command still answers */
export async function readCredits(url: string, get: typeof fetch = fetch): Promise<Credit[]> {
  try {
    const answer = await get(url)
    if (!answer.ok) return []
    const list: unknown = await answer.json()
    return Array.isArray(list) ? list.filter((c): c is Credit => typeof c?.title === 'string' && typeof c?.author === 'string') : []
  } catch {
    return []
  }
}

/** One line of the listing as plain words, also what the CRT shows */
export const creditLine = (c: Credit) => `"${c.title}" by ${c.author}, ${c.licence}${c.note ? ` (${c.note})` : ''}`

export const CreditsCommand: Command = {
  name: 'credits',
  description: 'Whose models and recordings are in the 3D world',
  usage: (
    <div className="font-mono text-sm">
      <p className="text-terminal mb-2">Usage:</p>
      <p className="text-gray-400">credits</p>
      <p className="text-gray-500 text-xs mt-2">Lists the work of other people used in the room and the world behind its door</p>
    </div>
  ),
  args: [],
  run: async () => {
    const lists = await Promise.all(LISTS.map(async ([heading, url]) => ({ heading, credits: await readCredits(versioned(url)) })))
    return (
      <div className="font-mono text-sm space-y-3">
        {lists
          .filter((l) => l.credits.length > 0)
          .map((l) => (
            <div key={l.heading} className="border border-terminal/50 rounded-lg p-4">
              <h3 className="text-xs text-gray-500 uppercase tracking-wide mb-2">{l.heading}</h3>
              <ul className="space-y-1">
                {l.credits.map((c) => (
                  <li key={c.file} className="text-gray-300">
                    <a href={c.url} target="_blank" rel="noopener noreferrer" className="text-terminal hover:underline">
                      {c.title}
                    </a>{' '}
                    by {c.author}, {c.licence}
                    {c.note && <span className="text-gray-500"> ({c.note})</span>}
                  </li>
                ))}
              </ul>
            </div>
          ))}
        <p className="text-gray-500 text-xs">
          Furniture, props and scanned surfaces: Poly Haven, CC0. Everything else, the music included, is made in code. Models were
          simplified, resized and recompressed; some were posed or coloured anew.
        </p>
      </div>
    )
  },
}

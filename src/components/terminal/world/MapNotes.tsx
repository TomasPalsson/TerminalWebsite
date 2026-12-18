'use client'

import React from 'react'
import { notebook, progress, useNotebookVersion } from './huntNotes'
import { shownNotes } from './huntNotesLive'

/** The notes beside the map: small things to do outdoors, ticked as they are done */
export function MapNotes() {
  useNotebookVersion()
  const book = notebook()
  const notes = shownNotes()
  const done = notes.filter((n) => book.done.includes(n.id)).length
  return (
    // Narrow on a phone, where the snowball button sits beside it
    <div className="max-w-[64%] sm:max-w-none px-3 py-2 font-mono text-xs bg-black/70 border border-neutral-800 rounded-sm text-gray-300">
      <p className="text-gray-500">
        notes <span className="text-terminal">{done}/{notes.length}</span>
      </p>
      <ul className="grid grid-cols-1 sm:grid-cols-2 [@media(max-height:500px)]:grid-cols-1 gap-x-4">
        {notes.map((n) => {
          const ticked = book.done.includes(n.id)
          return (
            <li key={n.id} className={ticked ? 'text-gray-500' : ''}>
              <span className="text-terminal">{ticked ? '[x] ' : '[ ] '}</span>
              {n.text}
              {progress(book, n.id) && <span className="text-gray-500"> {progress(book, n.id)}</span>}
            </li>
          )
        })}
      </ul>
    </div>
  )
}

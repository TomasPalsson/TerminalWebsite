'use client'

import React from 'react'
import { duration } from './huntRules'
import { huntRecord } from './huntRecord'
import { notebook, progress, useNotebookVersion } from './huntNotes'
import { shownNotes } from './huntNotesLive'

/** The notes beside the map: small things to do outdoors, ticked as they are done; and the best time, once a hunt has been finished */
export function MapNotes() {
  const { best, seconds } = huntRecord()
  useNotebookVersion()
  const book = notebook()
  const notes = shownNotes()
  const done = notes.filter((n) => book.done.includes(n.id)).length
  return (
    // Narrow on a phone, to be read in a glance
    <div className="max-w-[64%] sm:max-w-none px-3 py-2 font-mono text-xs bg-black/70 border border-neutral-800 rounded-sm text-gray-300">
      <p className="flex flex-wrap justify-between gap-x-4 text-gray-500">
        <span>
          notes <span className="text-terminal">{done}/{notes.length}</span>
        </span>
        {best !== null && (
          <span>
            best <span className="text-terminal">{duration(best)}</span> · this hunt {duration(seconds)}
          </span>
        )}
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

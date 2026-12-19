'use client'

import React from 'react'
import { duration } from './huntRules'
import { huntRecord } from './huntRecord'
import { notebook, progress, useNotebookVersion } from './huntNotes'
import { shownNotes } from './huntNotesLive'

/** How many of the notes shown are ticked, and how many are shown; read again whenever a note is ticked */
export function useNotesDone(): [number, number] {
  useNotebookVersion()
  const book = notebook()
  const notes = shownNotes()
  return [notes.filter((n) => book.done.includes(n.id)).length, notes.length]
}

/** The notes beside the map: small things to do outdoors, ticked as they are done; and the best time, once a hunt has been finished */
export function MapNotes({ className = '' }: { className?: string }) {
  const { best, seconds } = huntRecord()
  const [done, all] = useNotesDone()
  const book = notebook()
  return (
    <div className={`max-w-full px-3 py-2 font-mono text-xs bg-black/70 border border-neutral-800 rounded-sm text-gray-300 ${className}`}>
      <p className="flex flex-wrap justify-between gap-x-4 text-gray-500">
        <span>
          notes <span className="text-terminal">{done}/{all}</span>
        </span>
        {best !== null && (
          <span>
            best <span className="text-terminal">{duration(best)}</span> · this hunt {duration(seconds)}
          </span>
        )}
      </p>
      <ul className="grid grid-cols-1 sm:grid-cols-2 gap-x-4">
        {shownNotes().map((n) => {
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

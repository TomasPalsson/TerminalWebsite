'use client'

import React, { useState } from 'react'
import { ChevronRight, CornerDownLeft } from 'lucide-react'
import { exhibitView } from './exhibits'
import { activateExhibit } from './exhibitActions'
import { sceneStore } from './sceneStore'
import { keysBetween, pressKey } from './touchTyping'

/** Flies to the next thing in the room: the touch stand-in for walking around */
export function visitNextExhibit() {
  const { exhibits, focusedExhibit, discovered } = sceneStore.getState()
  if (exhibits.length === 0) return
  const last = focusedExhibit ?? discovered[discovered.length - 1]
  const next = exhibits[(exhibits.findIndex((e) => e.id === last) + 1) % exhibits.length]
  sceneStore.flyTo(exhibitView(next))
  activateExhibit(next.id)
}

/** Command line and tour button for devices without a keyboard */
export function TouchControls() {
  const [value, setValue] = useState('')

  const onChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    keysBetween(value, e.target.value).forEach(pressKey)
    setValue(e.target.value)
  }
  const onSubmit = (e: React.FormEvent) => {
    e.preventDefault()
    pressKey('Enter')
    setValue('')
  }

  return (
    <div className="flex items-center gap-2 px-3 py-2 bg-neutral-900/95 border-t border-neutral-800 z-10">
      <form onSubmit={onSubmit} className="flex flex-1 min-w-0 items-center gap-2">
        <input
          value={value}
          onChange={onChange}
          placeholder="type help"
          aria-label="Terminal command"
          autoCapitalize="none"
          autoComplete="off"
          autoCorrect="off"
          spellCheck={false}
          enterKeyHint="go"
          className="flex-1 min-w-0 bg-black border border-terminal/50 rounded-sm px-3 py-2 font-mono text-base text-white focus:border-terminal focus:outline-none"
        />
        <button type="submit" aria-label="Run command" className="p-3 rounded-sm text-terminal border border-terminal/40 transition hover:bg-terminal hover:text-black">
          <CornerDownLeft size={16} />
        </button>
      </form>
      <button
        onClick={visitNextExhibit}
        className="inline-flex items-center gap-1 px-3 py-2.5 font-mono text-sm rounded-sm bg-terminal text-black transition hover:bg-terminal/90"
      >
        Tour
        <ChevronRight size={16} />
      </button>
    </div>
  )
}

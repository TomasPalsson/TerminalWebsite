'use client'

import React, { useCallback, useEffect, useState } from 'react'
import { useTouchDevice } from '../useTouchDevice'
import { startOver } from './lightHunt'
import { onRestartKey } from './wishes'

/**
 * A fresh hunt (the best time stays): asked twice, so a stray tap does not throw away an evening's finds. `keyed`:
 * R does it too (`pressRestart`, from the walking keys), for whoever holds the mouse for looking and has no pointer
 * to press it with; only one on the screen at a time may be keyed, or one press would ask and answer at once.
 */
export function StartOver({ keyed = true, label = 'start the hunt over' }: { keyed?: boolean; label?: string }) {
  const [sure, setSure] = useState(false)
  const touch = useTouchDevice()
  const go = useCallback(() => {
    if (!sure) return setSure(true)
    setSure(false)
    startOver()
  }, [sure])
  useEffect(() => (keyed ? onRestartKey(go) : undefined), [go, keyed])
  return (
    <button onClick={go} className="pointer-events-auto inline-flex items-center gap-2 px-4 py-2 font-mono text-xs sm:text-sm bg-black/70 transition rounded-sm text-terminal hover:bg-terminal hover:text-black">
      {sure ? 'scatter them all again?' : label}
      {!touch && keyed && ' (R)'}
    </button>
  )
}

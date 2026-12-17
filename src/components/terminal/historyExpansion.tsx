import React from 'react'

type Expansion = { tokens: string[]; error: React.ReactNode | null }

/** Replaces !!, !$ and !* with the last command or its arguments */
export function expandHistory(tokens: string[], last: string[]): Expansion {
  const out: string[] = []
  let error: string | null = null
  tokens.forEach((token) => {
    if (token === '!!') {
      if (last.length) out.push(...last)
      else error = 'No previous command to repeat.'
    } else if (token === '!$') {
      if (last.length > 1) out.push(last[last.length - 1])
      else error = 'No previous argument to use.'
    } else if (token === '!*') {
      if (last.length > 1) out.push(...last.slice(1))
      else error = 'No previous arguments to use.'
    } else out.push(token)
  })
  return { tokens: out, error: error && <span className="text-red-500">{error}</span> }
}

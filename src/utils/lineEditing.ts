export type Line = { text: string; cursor: number }
type KeyPress = Pick<KeyboardEvent, 'key' | 'ctrlKey' | 'metaKey' | 'altKey'>

/** Start of the word the cursor is in or just after */
const wordStart = (text: string, cursor: number) => text.slice(0, cursor).replace(/\S+\s*$/, '').length
const wordEnd = (text: string, cursor: number) => cursor + (text.slice(cursor).match(/^\s*\S*/)?.[0].length ?? 0)

const cut = (text: string, from: number, to: number): Line => ({ text: text.slice(0, from) + text.slice(to), cursor: from })

/** Ctrl shortcuts every shell has */
const CONTROL: Record<string, (text: string, cursor: number) => Line> = {
  a: (text) => ({ text, cursor: 0 }),
  e: (text) => ({ text, cursor: text.length }),
  u: (text, cursor) => cut(text, 0, cursor),
  k: (text, cursor) => cut(text, cursor, text.length),
  w: (text, cursor) => cut(text, wordStart(text, cursor), cursor),
}

const byWord = (e: KeyPress) => e.ctrlKey || e.altKey

/** The same keys without modifiers, or with Ctrl/Alt to go a word at a time */
const NAMED: Record<string, (text: string, cursor: number, word: boolean) => Line> = {
  Home: (text) => ({ text, cursor: 0 }),
  End: (text) => ({ text, cursor: text.length }),
  ArrowLeft: (text, cursor, word) => ({ text, cursor: word ? wordStart(text, cursor) : Math.max(0, cursor - 1) }),
  ArrowRight: (text, cursor, word) => ({ text, cursor: word ? wordEnd(text, cursor) : Math.min(text.length, cursor + 1) }),
  Backspace: (text, cursor, word) => cut(text, word ? wordStart(text, cursor) : Math.max(0, cursor - 1), cursor),
  Delete: (text, cursor, word) => cut(text, cursor, word ? wordEnd(text, cursor) : cursor + 1),
  Enter: (text) => ({ text: text + '\n', cursor: text.length + 1 }),
}

/** The line after a key, or null when the key is not for editing (browser shortcuts stay the browser's) */
export function editLine(text: string, cursor: number, e: KeyPress): Line | null {
  const named = NAMED[e.key]
  if (named) return e.metaKey ? null : named(text, cursor, byWord(e))
  if (e.key.length !== 1) return null
  if (e.ctrlKey && !e.altKey) return CONTROL[e.key.toLowerCase()]?.(text, cursor) ?? null
  // AltGr types @, { and friends on Nordic keyboards and reports Ctrl+Alt
  if (e.metaKey || (e.altKey && !e.ctrlKey && /^[a-z]$/i.test(e.key))) return null
  return { text: text.slice(0, cursor) + e.key + text.slice(cursor), cursor: cursor + 1 }
}

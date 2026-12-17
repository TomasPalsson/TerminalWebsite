/** Everything the CRT needs to draw the line being typed */
export type LiveLine = {
  text: string
  cursor: number
  /** Rest of the command it expects, shown dim until accepted */
  ghost: string
  /** Completions offered by Tab */
  hints: string[]
  /** What Ctrl+R has found, or null when not searching */
  search: string | null
  /** False once the first word can no longer become a command */
  valid: boolean
}

type Typed = {
  text: string
  cursor: number
  history: string[]
  commands: string[]
  hints: string[] | null
  searching: boolean
}

export const IDLE_LINE: LiveLine = { text: '', cursor: 0, ghost: '', hints: [], search: null, valid: true }

/** The rest of the newest matching command, else of the shortest command name that fits */
export function suggestRest(text: string, history: string[], commands: string[]): string {
  if (!text.trim()) return ''
  const recent = [...history].reverse().find((line) => line.length > text.length && line.startsWith(text))
  const name = [...commands].sort((a, b) => a.length - b.length).find((c) => c.length > text.length && c.startsWith(text))
  return (recent ?? name ?? '').slice(text.length)
}

export function describeLine({ text, cursor, history, commands, hints, searching }: Typed): LiveLine {
  const line = text.replace(/\n$/, '')
  if (searching) {
    const match = [...history].reverse().find((cmd) => cmd.toLowerCase().includes(line.toLowerCase()))
    return { ...IDLE_LINE, text: line, cursor, search: match ?? '' }
  }
  const [first] = line.trimStart().split(/\s/)
  const open = !/\s/.test(line.trimStart())
  const valid = !first || first.startsWith('!') || commands.some((c) => (open ? c.startsWith(first) : c === first))
  const ghost = cursor >= line.length && !hints ? suggestRest(line, history, commands) : ''
  return { text: line, cursor: Math.min(cursor, line.length), ghost, hints: hints ?? [], search: null, valid }
}

const KEY = 'terminal3d-best-scores'

export function bestScores(): Record<string, number> {
  try {
    const saved: unknown = JSON.parse(localStorage.getItem(KEY) ?? '{}')
    return saved && typeof saved === 'object' ? (saved as Record<string, number>) : {}
  } catch {
    // Storage unavailable (private mode) or damaged
    return {}
  }
}

/** Keeps the score if it beats the old one; returns the best */
export function recordScore(id: string, score: number): number {
  const all = bestScores()
  const best = Math.max(score, Number(all[id]) || 0)
  try {
    localStorage.setItem(KEY, JSON.stringify({ ...all, [id]: best }))
  } catch {
    // Not kept, still shown
  }
  return best
}

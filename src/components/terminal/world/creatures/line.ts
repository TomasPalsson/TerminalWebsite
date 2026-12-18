/**
 * A line that downloads wait in. The first few are let through together: they are what is needed at once. The rest
 * follow in the order given, a few at a time, so that what stands first has the wire to itself and what stands last
 * holds nobody up. One that takes too long keeps its place on the wire but no longer its place in the line: the next
 * is let through beside it.
 */
export type Line<T> = {
  /** Lets the first ones through; asking twice does nothing */
  begin: () => void
  /** Resolves when this one's turn has come; null when it has come already, or the line was never begun: then nobody is ahead */
  turnOf: (item: T) => Promise<void> | null
}

type Clock = { after: (run: () => void, ms: number) => void }
const wallClock: Clock = { after: (run, ms) => void setTimeout(run, ms) }

export type LineOptions = {
  /** How many are let through together at the start */
  first: number
  /** How many may be on their way at once after that */
  width: number
  /** How long (ms) one may hold a place in the line; for ever when left out */
  patience?: number
  clock?: Clock
}

/** `load` starts one download and says when it is done */
export function makeLine<T>(order: readonly T[], load: (item: T) => Promise<unknown>, { first, width, patience = Infinity, clock = wallClock }: LineOptions): Line<T> {
  const waiting = new Map<T, { turn: Promise<void>; come: () => void }>()
  for (const item of order) {
    let come = () => {}
    const turn = new Promise<void>((done) => (come = done))
    waiting.set(item, { turn, come })
  }
  const queue = [...waiting.keys()]
  let begun = false
  let onTheWay = 0
  const letThrough = (item: T) => {
    let counted = true
    const leave = () => {
      if (!counted) return
      counted = false
      onTheWay -= 1
      fill(width)
    }
    onTheWay += 1
    let done: Promise<unknown>
    try {
      done = load(item)
    } catch {
      done = Promise.resolve()
    }
    waiting.get(item)?.come()
    waiting.delete(item)
    void done.then(leave, leave)
    if (Number.isFinite(patience)) clock.after(leave, patience)
  }
  function fill(room: number) {
    while (onTheWay < room && queue.length > 0) letThrough(queue.shift() as T)
  }
  const begin = () => {
    if (begun) return
    begun = true
    fill(Math.max(first, width))
  }
  const turnOf = (item: T) => (begun ? (waiting.get(item)?.turn ?? null) : null)
  return { begin, turnOf }
}

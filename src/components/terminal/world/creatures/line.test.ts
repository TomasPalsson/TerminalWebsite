import { describe, expect, it } from 'vitest'
import { makeLine } from './line'

/** Downloads that finish when told to */
function wire() {
  const started: string[] = []
  const finish = new Map<string, (ok: boolean) => void>()
  const load = (name: string) => {
    started.push(name)
    return new Promise<void>((done, fail) => finish.set(name, (ok) => (ok ? done() : fail(new Error('lost')))))
  }
  return { started, load, finish: (name: string, ok = true) => finish.get(name)?.(ok) }
}
const tick = () => new Promise((done) => setTimeout(done, 0))

describe('makeLine', () => {
  it('starts nothing until asked, then only the first few, in order', () => {
    const w = wire()
    const line = makeLine(['a', 'b', 'c', 'd', 'e'], w.load, { first: 2, width: 2 })
    expect(w.started).toEqual([])
    line.begin()
    line.begin()
    expect(w.started).toEqual(['a', 'b'])
  })

  it('lets the next through when one is done, whichever lane it was in', async () => {
    const w = wire()
    const line = makeLine(['a', 'b', 'c', 'd'], w.load, { first: 2, width: 2 })
    line.begin()
    w.finish('b')
    await tick()
    expect(w.started).toEqual(['a', 'b', 'c'])
    w.finish('c')
    await tick()
    expect(w.started).toEqual(['a', 'b', 'c', 'd'])
    w.finish('a')
    w.finish('d')
    await tick()
    expect(w.started).toEqual(['a', 'b', 'c', 'd'])
  })

  it('is not held up by one that fails, or by one that throws at once', async () => {
    const w = wire()
    const line = makeLine(['a', 'b', 'c'], (name) => {
      if (name === 'b') {
        w.started.push(name)
        throw new Error('broken')
      }
      return w.load(name)
    }, { first: 1, width: 1 })
    line.begin()
    w.finish('a', false)
    await tick()
    await tick()
    expect(w.started).toEqual(['a', 'b', 'c'])
  })

  it('tells each when its turn has come, and says null once it has', async () => {
    const w = wire()
    const line = makeLine(['a', 'b', 'c'], w.load, { first: 1, width: 1 })
    const seen: string[] = []
    line.begin()
    void line.turnOf('c')?.then(() => seen.push('c'))
    void line.turnOf('b')?.then(() => seen.push('b'))
    expect(w.started).toEqual(['a'])
    expect(line.turnOf('a')).toBeNull()
    w.finish('a')
    await tick()
    expect(seen).toEqual(['b'])
    expect(line.turnOf('b')).toBeNull()
    expect(line.turnOf('c')).not.toBeNull()
    w.finish('b')
    await tick()
    expect(seen).toEqual(['b', 'c'])
  })

  it('holds nobody back before it has begun, or who was never in it', () => {
    const w = wire()
    const line = makeLine(['a', 'b'], w.load, { first: 1, width: 1 })
    // A place drawn by itself, with no line begun, fetches its model straight away
    expect(line.turnOf('b')).toBeNull()
    expect(w.started).toEqual([])
    line.begin()
    expect(line.turnOf('b')).not.toBeNull()
    expect(line.turnOf('z')).toBeNull()
  })

  it('lets the next through beside one that takes too long, once', async () => {
    const w = wire()
    const alarms: (() => void)[] = []
    const line = makeLine(['a', 'b', 'c', 'd'], w.load, { first: 1, width: 1, patience: 8000, clock: { after: (run) => void alarms.push(run) } })
    line.begin()
    alarms[0]()
    expect(w.started).toEqual(['a', 'b'])
    // The slow one arriving at last does not let another through: its place was given away already
    w.finish('a')
    await tick()
    expect(w.started).toEqual(['a', 'b'])
    w.finish('b')
    await tick()
    expect(w.started).toEqual(['a', 'b', 'c'])
  })

  it('lets the first ones through together, and the rest only as fast as the width allows', async () => {
    const w = wire()
    const line = makeLine(['a', 'b', 'c', 'd', 'e', 'f', 'g'], w.load, { first: 4, width: 2 })
    line.begin()
    expect(w.started).toEqual(['a', 'b', 'c', 'd'])
    // Four on their way, then three: still more than two, so nobody new
    w.finish('a')
    w.finish('c')
    await tick()
    expect(w.started).toEqual(['a', 'b', 'c', 'd'])
    w.finish('b')
    await tick()
    expect(w.started).toEqual(['a', 'b', 'c', 'd', 'e'])
    w.finish('d')
    w.finish('e')
    await tick()
    expect(w.started).toEqual(['a', 'b', 'c', 'd', 'e', 'f', 'g'])
  })
})

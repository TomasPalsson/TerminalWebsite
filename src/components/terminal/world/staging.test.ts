import { describe, expect, it, vi } from 'vitest'
import { act, renderHook } from '@testing-library/react'
import type { Scans } from './scans'
import { browserSlots, noProgress, noteBuilt, useWorldWanted, wantWorld, whenReady, type Slots } from './staging'

/** Gaps that open only when the test says so */
function handSlots() {
  const waiting: { kind: 'idle' | 'soon'; run: () => void }[] = []
  const slot = (kind: 'idle' | 'soon') => (run: () => void) => {
    const entry = { kind, run }
    waiting.push(entry)
    return () => {
      const at = waiting.indexOf(entry)
      if (at >= 0) waiting.splice(at, 1)
    }
  }
  const slots: Slots = { idle: slot('idle'), soon: slot('soon') }
  const open = () => waiting.shift()?.run()
  return { slots, waiting, open }
}

describe('whenReady', () => {
  it('never calls back in the same breath it was asked in', () => {
    const { slots, open } = handSlots()
    const then = vi.fn()
    whenReady(() => true, then, false, slots)
    expect(then).not.toHaveBeenCalled()
    open()
    expect(then).toHaveBeenCalledTimes(1)
  })

  it('asks again gap after gap until the answer is yes, then stops', () => {
    const { slots, waiting, open } = handSlots()
    const then = vi.fn()
    let asked = 0
    whenReady(() => ++asked >= 3, then, false, slots)
    open()
    open()
    expect(then).not.toHaveBeenCalled()
    open()
    expect(then).toHaveBeenCalledTimes(1)
    expect(asked).toBe(3)
    expect(waiting).toHaveLength(0)
  })

  it('waits for idle moments when patient and short gaps when not', () => {
    const patient = handSlots()
    whenReady(() => false, () => {}, true, patient.slots)
    patient.open()
    expect(patient.waiting.map((w) => w.kind)).toEqual(['idle'])
    const hasty = handSlots()
    whenReady(() => false, () => {}, false, hasty.slots)
    hasty.open()
    expect(hasty.waiting.map((w) => w.kind)).toEqual(['soon'])
  })

  it('can be called off, before or between questions', () => {
    const { slots, waiting, open } = handSlots()
    const then = vi.fn()
    const ready = vi.fn(() => false)
    const off = whenReady(ready, then, true, slots)
    open()
    off()
    expect(waiting).toHaveLength(0)
    open()
    expect(ready).toHaveBeenCalledTimes(1)
    expect(then).not.toHaveBeenCalled()
  })

  it('keeps quiet if called off from inside a gap that already opened', () => {
    const { slots } = handSlots()
    const runs: (() => void)[] = []
    const leaky: Slots = { ...slots, soon: (run) => (runs.push(run), () => {}) }
    const then = vi.fn()
    const off = whenReady(() => true, then, false, leaky)
    off()
    runs.forEach((run) => run())
    expect(then).not.toHaveBeenCalled()
  })
})

describe('browserSlots', () => {
  it('opens a short gap with a timer, and closes it again', () => {
    vi.useFakeTimers()
    const run = vi.fn()
    browserSlots.soon(run)
    const cancel = browserSlots.soon(run)
    cancel()
    vi.runAllTimers()
    expect(run).toHaveBeenCalledTimes(1)
    vi.useRealTimers()
  })

  it('falls back to a timer where the browser has no idle callback', () => {
    vi.useFakeTimers()
    vi.stubGlobal('requestIdleCallback', undefined)
    const run = vi.fn()
    browserSlots.idle(run)
    browserSlots.idle(run)()
    vi.runAllTimers()
    expect(run).toHaveBeenCalledTimes(1)
    vi.unstubAllGlobals()
    vi.useRealTimers()
  })
})

describe('noteBuilt', () => {
  it('only ever counts up, and keeps the pictures it was handed', () => {
    const progress = noProgress()
    const scans = {} as Scans
    noteBuilt(progress, 3, scans)
    noteBuilt(progress, 2, scans)
    expect(progress).toEqual({ built: 3, scans })
  })
})

describe('wantWorld', () => {
  it('tells whoever watches, once', () => {
    const seen: boolean[] = []
    const { unmount } = renderHook(() => seen.push(useWorldWanted()))
    act(() => wantWorld())
    act(() => wantWorld())
    unmount()
    expect(seen).toEqual([false, true])
  })
})

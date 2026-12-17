'use client'

import { useSyncExternalStore } from 'react'

const QUERY = '(pointer: coarse)'

export const isTouchDevice = () => window.matchMedia?.(QUERY).matches ?? false

const subscribe = (onChange: () => void) => {
  const query = window.matchMedia?.(QUERY)
  query?.addEventListener('change', onChange)
  return () => query?.removeEventListener('change', onChange)
}

/** True when the main pointer is a finger: no keyboard, no pointer lock */
export const useTouchDevice = () => useSyncExternalStore(subscribe, isTouchDevice, () => false)

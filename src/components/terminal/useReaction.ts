import { useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import { reactions } from './reactions'

/** Seconds since `key` was last bumped, as a ref to read every frame; Infinity before the first time */
export function useReaction(key: keyof typeof reactions) {
  const seen = useRef(reactions[key])
  const since = useRef(Infinity)
  useFrame((_, delta) => {
    if (reactions[key] !== seen.current) {
      seen.current = reactions[key]
      since.current = 0
    } else since.current += delta
  })
  return since
}

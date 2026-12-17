'use client'

import { useEffect } from 'react'
import { setHearth, setMusic } from '../../utils/roomAudio'
import { SHOTS, SHOT_SECONDS, roomShots } from './film'
import { useSceneStore } from './sceneStore'
import { useTouchDevice } from './useTouchDevice'

/** Whether the record is turning: switched on by hand, or scoring the film. The party brings its own tune. */
export const useMusicPlaying = () => useSceneStore((s) => s.sound && ((s.music && s.place === 'room') || s.film) && !s.party)

/** Where in the score the film goes outside, in seconds */
const FILM_MUSIC = SHOTS.length * SHOT_SECONDS

/** Where the score gathers itself, in seconds */
const STORM_CUE = 91

/** Music when asked for; fire and wind only for those who got up to look around, not while typing */
export function RoomSound() {
  const music = useMusicPlaying()
  const film = useSceneStore((s) => s.film)
  const storm = useSceneStore((s) => s.sound && s.storm && s.place === 'world' && !s.film)
  const touch = useTouchDevice()
  const inRoom = useSceneStore((s) => s.sound && s.place === 'room' && (s.walk || s.film))
  useEffect(() => {
    // A shorter film joins later, so the climax still falls on its last shots
    // All the lights are home: the orchestra comes in just before its climax
    if (storm) setMusic(true, STORM_CUE)
    else setMusic(music, film ? FILM_MUSIC - roomShots(touch).length * SHOT_SECONDS : 0)
    return () => setMusic(false)
  }, [music, storm, film, touch])
  useEffect(() => {
    setHearth(inRoom)
    return () => setHearth(false)
  }, [inRoom])
  return null
}

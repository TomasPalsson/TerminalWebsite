'use client'

import React, { useEffect, useRef, useState } from 'react'
import { ArrowUp, Map as MapIcon, Snowflake, Sparkles } from 'lucide-react'
import { useSceneStore, sceneStore } from '../sceneStore'
import { touchAimed } from '../touch/TouchWorld'
import { useTouchDevice } from '../useTouchDevice'
import { HIDDEN_LIGHTS, nearestLight } from './lightHunt'
import { travel } from './place'
import { PLACES, placeAt, type PlaceId } from './terrain'
import { throwSnowball } from './wishes'
import { whereabouts } from './whereabouts'
import { WorldMap } from './WorldMap'

/** Looks at where the visitor is a few times a second, which is as often as text needs */
function useWhereabouts() {
  const [here, setHere] = useState<{ place: PlaceId | null; bearing: number; metres: number }>({ place: null, bearing: 0, metres: 0 })
  const lights = useSceneStore((s) => s.lights)
  useEffect(() => {
    const timer = setInterval(() => {
      const { x, z, yaw } = whereabouts
      const light = nearestLight(x, z, lights)
      const bearing = light ? Math.atan2(light.x - x, -(light.z - z)) + yaw : 0
      setHere({ place: placeAt(x, z), bearing, metres: light ? Math.round(Math.hypot(light.x - x, light.z - z)) : 0 })
    }, 160)
    return () => clearInterval(timer)
  }, [lights])
  return here
}

/** The name of a place, on the way in */
function PlaceName({ place }: { place: PlaceId | null }) {
  const [shown, setShown] = useState<PlaceId | null>(null)
  const last = useRef<PlaceId | null>(null)
  useEffect(() => {
    if (!place || place === last.current) return
    last.current = place
    const show = setTimeout(() => setShown(place), 0)
    const hide = setTimeout(() => setShown(null), 3200)
    return () => {
      clearTimeout(show)
      clearTimeout(hide)
    }
  }, [place])
  return (
    <p className={`absolute inset-x-0 top-[18%] text-center font-mono text-2xl sm:text-4xl text-white drop-shadow-lg transition-opacity duration-1000 ${shown ? 'opacity-100' : 'opacity-0'}`}>
      {shown && PLACES[shown].name}
    </p>
  )
}

const PILL = 'inline-flex items-center gap-2 px-3 py-1.5 font-mono text-xs bg-black/70 border border-neutral-800 rounded-full text-gray-300'

/** How many lights are home, and which way the next one is */
function Lights({ bearing, metres }: { bearing: number; metres: number }) {
  const found = useSceneStore((s) => s.lights.length)
  const all = found >= HIDDEN_LIGHTS.length
  const needle = useRef<SVGSVGElement>(null)
  useEffect(() => {
    needle.current?.style.setProperty('transform', `rotate(${bearing}rad)`)
  }, [bearing])
  return (
    <span className={PILL}>
      <Sparkles size={12} className="text-terminal" />
      {all ? 'every light is home' : `${found}/${HIDDEN_LIGHTS.length} lights`}
      {!all && (
        <>
          <ArrowUp ref={needle} size={14} className="text-terminal transition-transform" />
          {metres} m
        </>
      )}
    </span>
  )
}

/** What thumbs need besides the stick: use, throw */
function ThumbButtons() {
  const label = useSceneStore((s) => s.pointedAt)
  const button = 'pointer-events-auto touch-none select-none flex items-center justify-center rounded-full bg-black/70 border border-terminal/50 text-terminal active:bg-terminal active:text-black transition font-mono'
  return (
    <div className="absolute right-4 bottom-20 flex flex-col items-end gap-3">
      {label && (
        <button className={`${button} px-4 py-3 text-xs max-w-[60vw]`} onPointerDown={(e) => e.stopPropagation()} onClick={() => touchAimed()}>
          {label}
        </button>
      )}
      <button aria-label="Throw a snowball" className={`${button} w-14 h-14`} onPointerDown={(e) => e.stopPropagation()} onClick={throwSnowball}>
        <Snowflake size={20} />
      </button>
    </div>
  )
}

/** Everything written over the world outside */
export function WorldHud() {
  const outside = useSceneStore((s) => s.place === 'world' && s.walk && !s.travelling)
  if (!outside) return null
  return <Outside />
}

function Outside() {
  const touch = useTouchDevice()
  const map = useSceneStore((s) => s.map)
  const here = useWhereabouts()
  return (
    <div className="absolute inset-0 z-20 pointer-events-none">
      <PlaceName place={here.place} />
      <div className="absolute left-4 top-4 flex flex-wrap items-center gap-2">
        <Lights bearing={here.bearing} metres={here.metres} />
        <button onClick={() => sceneStore.toggle('map')} className={`${PILL} pointer-events-auto transition hover:text-terminal`}>
          <MapIcon size={12} className="text-terminal" />
          Map{!touch && ' (M)'}
        </button>
        {touch && (
          <button onClick={() => void travel('room', false)} className={`${PILL} pointer-events-auto transition hover:text-terminal`}>
            Terminal
          </button>
        )}
      </div>
      {touch && <ThumbButtons />}
      {map && <WorldMap here={here.place} />}
    </div>
  )
}

'use client'

import React, { useEffect, useRef, useState } from 'react'
import { ArrowUp, ChevronsUp, Map as MapIcon, Snowflake, Sparkles } from 'lucide-react'
import { useSceneStore, sceneStore } from '../sceneStore'
import { touchAimed } from '../touch/TouchWorld'
import { useTouchDevice } from '../useTouchDevice'
import { HotEdge, Hunt, HuntEnding, endTrip, sinceFind } from './HuntHud'
import { useHuntNews } from './huntNews'
import { NEAR, needleOut, warmth, warmthWord } from './huntRules'
import { HIDDEN_LIGHTS, liveHint, nearestLight } from './lightHunt'
import { travel } from './place'
import { PLACES, placeAt, type PlaceId } from './terrain'
import { jump, throwSnowball } from './wishes'
import { whereabouts } from './whereabouts'
import { WorldMap } from './WorldMap'

/** Where the visitor is, as the HUD needs it; `needle`: it has been long enough without a find for the needle to come out */
type Here = { place: PlaceId | null; bearing: number; metres: number; hint: string | null; needle: boolean }

/** Looks at where the visitor is a few times a second, which is as often as text needs */
function useWhereabouts() {
  const [here, setHere] = useState<Here>({ place: null, bearing: 0, metres: Infinity, hint: null, needle: false })
  const lights = useSceneStore((s) => s.lights)
  useEffect(() => {
    const timer = setInterval(() => {
      const { x, z, yaw } = whereabouts
      const light = nearestLight(x, z, lights)
      const bearing = light ? Math.atan2(light.x - x, -(light.z - z)) + yaw : 0
      const metres = light ? Math.round(Math.hypot(light.x - x, light.z - z)) : Infinity
      setHere({ place: placeAt(x, z), bearing, metres, hint: light && metres < NEAR ? liveHint(light) : null, needle: needleOut(sinceFind()) })
    }, 160)
    return () => clearInterval(timer)
  }, [lights])
  return here
}

/** The name of a place, on the way in; held back while the hunt's closing card is up */
function PlaceName({ place }: { place: PlaceId | null }) {
  const ending = useHuntNews((n) => n.ending)
  const [named, setShown] = useState<PlaceId | null>(null)
  const shown = ending ? null : named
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

/** Seconds the count glows after a light goes home */
const GLOW = 1.8

/** Whether the count has just gone up: true for a moment after each light goes home on this trip */
function useJustFound(found: number) {
  const [glow, setGlow] = useState(false)
  const last = useRef(found)
  useEffect(() => {
    if (found <= last.current) {
      last.current = found
      return
    }
    last.current = found
    const on = setTimeout(() => setGlow(true), 0)
    const off = setTimeout(() => setGlow(false), GLOW * 1000)
    return () => {
      clearTimeout(on)
      clearTimeout(off)
    }
  }, [found])
  return glow
}

/** How many lights are home, and which way the next one is: hot and cold when near, and the needle from afar once searching has gone on a while */
function Lights({ bearing, metres, needle: out }: { bearing: number; metres: number; needle: boolean }) {
  const found = useSceneStore((s) => s.lights.length)
  const all = found >= HIDDEN_LIGHTS.length
  const glow = useJustFound(found)
  const needle = useRef<SVGSVGElement>(null)
  useEffect(() => {
    needle.current?.style.setProperty('transform', `rotate(${bearing}rad)`)
  }, [bearing])
  return (
    <span className={`${PILL} transition duration-700 ${glow ? 'border-terminal text-white shadow-[0_0_14px_var(--terminal)]' : ''}`}>
      <Sparkles size={12} className={`text-terminal transition-transform duration-700 ${glow ? 'scale-150 rotate-45' : ''}`} />
      {all ? 'every light is home' : `${found}/${HIDDEN_LIGHTS.length} lights`}
      {!all && (metres < NEAR || !out) && <span className="text-terminal">{warmthWord(warmth(metres))}</span>}
      {!all && metres >= NEAR && out && (
        <>
          <ArrowUp ref={needle} size={14} className="text-terminal transition-transform" />
          {Number.isFinite(metres) && `${metres} m`}
        </>
      )}
    </span>
  )
}

/**
 * What thumbs need besides the stick: use, and side by side under the right thumb a snowball and Jump (in the
 * corner). Jump goes on the press, not the release, or it comes late. Over the hint at the bottom and the slow-machine
 * link, under the line at the top, even on a phone as small as an iPhone SE either way up.
 */
function ThumbButtons() {
  const label = useSceneStore((s) => s.pointedAt)
  const button = 'pointer-events-auto touch-none select-none flex items-center justify-center rounded-full bg-black/70 border border-terminal/50 text-terminal active:bg-terminal active:text-black transition font-mono'
  const round = `${button} w-14 h-14 [@media(max-height:500px)]:w-12 [@media(max-height:500px)]:h-12`
  return (
    // A phone on its side is short: smaller buttons, lower, so the line and its note at the top stay clear
    <div className="absolute right-4 bottom-24 [@media(max-height:500px)]:bottom-20 flex flex-col items-end gap-3">
      {label && (
        <button className={`${button} px-4 py-3 text-xs max-w-[60vw]`} onPointerDown={(e) => e.stopPropagation()} onClick={() => touchAimed()}>
          {label}
        </button>
      )}
      <div className="flex items-end gap-3">
        <button aria-label="Throw a snowball" className={round} onPointerDown={(e) => e.stopPropagation()} onClick={throwSnowball}>
          <Snowflake size={20} />
        </button>
        <button
          aria-label="Jump"
          className={round}
          onPointerDown={(e) => {
            e.stopPropagation()
            jump()
          }}
        >
          <ChevronsUp size={22} />
        </button>
      </div>
    </div>
  )
}

/** Everything written over the world outside */
export function WorldHud() {
  const indoors = useSceneStore((s) => s.place === 'room')
  useEffect(() => {
    if (indoors) endTrip()
  }, [indoors])
  const outside = useSceneStore((s) => s.place === 'world' && s.walk && !s.travelling)
  if (!outside) return <HuntEnding />
  return <Outside />
}

function Outside() {
  const touch = useTouchDevice()
  const map = useSceneStore((s) => s.map)
  const here = useWhereabouts()
  return (
    <div className="absolute inset-0 z-20 pointer-events-none">
      <HotEdge warmth={warmth(here.metres)} />
      <PlaceName place={here.place} />
      <div className="absolute left-4 right-4 top-4 flex flex-wrap items-center gap-2">
        <Lights bearing={here.bearing} metres={here.metres} needle={here.needle} />
        <button onClick={() => sceneStore.toggle('map')} className={`${PILL} pointer-events-auto transition hover:text-terminal`}>
          <MapIcon size={12} className="text-terminal" />
          Map{!touch && ' (M)'}
        </button>
        {touch && (
          <button onClick={() => void travel('room', false)} className={`${PILL} pointer-events-auto transition hover:text-terminal`}>
            Terminal
          </button>
        )}
        <Hunt warmth={warmth(here.metres)} hint={here.hint} />
      </div>
      <HuntEnding />
      {/* The map covers the view, and its notes take the right-hand side when the phone is on its side */}
      {touch && !map && <ThumbButtons />}
      {map && <WorldMap here={here.place} />}
    </div>
  )
}

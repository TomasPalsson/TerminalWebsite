'use client'

import React, { Fragment, useEffect, useRef, useState } from 'react'
import { sceneStore, useSceneStore } from '../sceneStore'
import { HOT, LOST, LOST_AFTER, WARMER, endingLines, greeting, pingEvery } from './huntRules'
import { addHuntTime, flushHunt, huntRecord, previousBest } from './huntRecord'
import { beat, holdNotes, huntNews, hush, say, showEnding, useHuntNews } from './huntNews'
import { ping } from './huntSound'
import { HIDDEN_LIGHTS } from './lightHunt'
import { StartOver } from './StartOver'

/** Whether this trip outdoors has been greeted yet: once a trip, not again after every sledge pull-up */
let greeted = false

/** Back indoors: the next trip out is greeted again, and nothing is left being said */
export function endTrip() {
  greeted = false
  Object.assign(drift, { seconds: 0, found: -1, told: false })
  flushHunt()
  hush()
}

/** The goal, the first time; the count, on a return */
function useGreeting() {
  useEffect(() => {
    if (greeted) return
    greeted = true
    const found = sceneStore.getState().lights.length
    // A moment for the eyes to get used to the dark first
    const timer = setTimeout(() => say(greeting(found, HIDDEN_LIGHTS.length), 6), 1500)
    return () => clearTimeout(timer)
  }, [])
}

/** Seconds this trip since a light last went home, and whether the bell has been suggested yet */
const drift = { seconds: 0, found: -1, told: false }

/** Seconds this trip since a light last went home (or since stepping out) */
export const sinceFind = () => drift.seconds

/** Counts the seconds spent outdoors while lights are still out there, and suggests the bell to somebody lost */
function useHuntClock() {
  useEffect(() => {
    const timer = setInterval(() => {
      const found = sceneStore.getState().lights.length
      if (found >= HIDDEN_LIGHTS.length) return
      addHuntTime(1)
      drift.seconds = found === drift.found ? drift.seconds + 1 : 0
      drift.found = found
      if (drift.seconds < LOST_AFTER || drift.told || huntNews().line) return
      drift.told = true
      say([LOST], 8)
    }, 1000)
    return () => {
      clearInterval(timer)
      flushHunt()
    }
  }, [])
}

/** A faint ping that comes quicker the nearer a light is: hot and cold by ear, and by the edge of the screen with the sound off too */
function usePings(warmth: number) {
  const latest = useRef(warmth)
  useEffect(() => {
    latest.current = warmth
  }, [warmth])
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout>
    const tick = () => {
      const w = latest.current
      const { sound, sledging } = sceneStore.getState()
      if (!sledging && w > 0) beat()
      if (sound && !sledging && w > 0) ping(w)
      timer = setTimeout(tick, Number.isFinite(pingEvery(w)) ? pingEvery(w) * 1000 : 500)
    }
    timer = setTimeout(tick, 500)
    return () => clearTimeout(timer)
  }, [])
}

/** How wide the line and its note may be: on a phone on its side, the left 56%, clear of the buttons on the right */
const LINE_WIDTH = 'max-w-[85vw] [@media(max-height:500px)]:max-w-[56vw] [@media(min-width:640px)_and_(min-height:501px)]:max-w-md'

/**
 * One line in the terminal's voice: what the hunt has to say, or else the hint of the light that is near; a ticked
 * note goes quietly under it. Both step aside while the closing card or the map is up, which would lie on them on a
 * short screen (the map's own notes show what was ticked); the note waits for them to go.
 */
function HuntLine({ hint }: { hint: string | null }) {
  const line = useHuntNews((n) => n.line)
  const nonce = useHuntNews((n) => n.nonce)
  const note = useHuntNews((n) => n.note)
  const ending = useHuntNews((n) => n.ending)
  const map = useSceneStore((s) => s.map)
  const aside = ending || map
  const text = aside ? null : (line ?? hint)
  // A note's time runs only while it can be read
  useEffect(() => holdNotes(aside), [aside])
  if (map) return null
  return (
    <div className="basis-full flex flex-col items-start gap-1">
      <p key={line ? nonce : 'hint'} className={`${LINE_WIDTH} px-3 py-1.5 font-mono text-xs sm:text-sm text-gray-200 bg-black/70 border border-neutral-800 rounded-sm transition-opacity duration-700 ${text ? 'opacity-100' : 'opacity-0'}`}>
        <span className="text-terminal">&gt; </span>
        {text ?? ''}
      </p>
      {note && !aside && <p className={`${LINE_WIDTH} px-3 py-1 font-mono text-xs text-gray-300 bg-black/70 border border-neutral-800 rounded-sm`}>{note}</p>}
    </div>
  )
}

/**
 * The edges of the screen breathe green with every ping once it is warmer, more when hot: from the corner of the
 * eye, without a number.
 */
export function HotEdge({ warmth }: { warmth: number }) {
  const pulse = useHuntNews((n) => n.beat)
  const strength = warmth >= HOT ? 'opacity-70' : warmth >= WARMER ? 'opacity-40' : 'opacity-0'
  return (
    <div className={`absolute inset-0 transition-opacity duration-700 ${strength}`}>
      <div key={pulse} className="absolute inset-0 opacity-0 animate-edge shadow-[inset_0_0_120px_-10px_var(--terminal)]" />
    </div>
  )
}

/** The closing card on a phone on its side: where it stands, and how it is packed */
const SIDEWAYS_CARD = ['[@media(max-height:500px)]:top-14', '[@media(max-height:500px)]:max-w-lg [@media(max-height:500px)]:gap-1 [@media(max-height:500px)]:py-2'] as const

/** Seconds the closing card stays up unless put away */
const CARD = 16

/** The score in its pieces ("your 2nd hunt: found in 3 min", "12 snowballs thrown"): where it has to break, it breaks between them, never inside one */
function ScoreLine({ score }: { score: string }) {
  const pieces = score.split(' · ')
  return (
    <p className="text-sm text-gray-200">
      {pieces.map((piece, i) => (
        <Fragment key={piece}>
          {i > 0 ? ' · ' : ''}
          <span className="whitespace-nowrap">{piece}</span>
        </Fragment>
      ))}
    </p>
  )
}

/** The closing moment: what was done, kept light, the best time, and an invitation to stay or go again */
function EndCard() {
  const ending = useHuntNews((n) => n.ending)
  // The map would lie under it and has its own start-over (which answers R): the card steps aside while it is open
  const map = useSceneStore((s) => s.map)
  const [lines, setLines] = useState<string[]>([])
  useEffect(() => {
    if (!ending) return
    const show = setTimeout(() => setLines(endingLines(huntRecord(), previousBest())), 0)
    const timer = setTimeout(() => showEnding(false), CARD * 1000)
    return () => {
      clearTimeout(show)
      clearTimeout(timer)
    }
  }, [ending])
  if (!ending || !lines.length || map) return null
  const [title, score, best, invite] = lines
  return (
    // Under the top row on a narrow phone, where 30% down it would reach the walking hint at the bottom; on a phone on
    // its side wider, tighter and just under the top row, or it runs off the bottom
    <div className={`absolute inset-x-4 top-[30%] [@media(max-width:639px)_and_(min-height:501px)]:top-24 ${SIDEWAYS_CARD[0]} flex justify-center`}>
      <div className={`flex flex-col items-center gap-2 max-w-md sm:max-w-lg px-6 py-4 ${SIDEWAYS_CARD[1]} font-mono text-center bg-black/80 border border-terminal/50 rounded-lg shadow-lg`}>
        <p className="text-lg [@media(min-width:640px)_and_(min-height:501px)]:text-2xl text-terminal">{title}</p>
        <ScoreLine score={score} />
        <p className="text-xs sm:text-sm text-gray-300">{best}</p>
        <p className="text-xs sm:text-sm text-gray-500">{invite}</p>
        <div className="flex flex-wrap justify-center gap-2">
          <button onClick={() => showEnding(false)} className="pointer-events-auto inline-flex items-center gap-2 px-4 py-2 font-mono text-xs sm:text-sm transition rounded-sm text-terminal hover:bg-terminal hover:text-black">
            keep wandering
          </button>
          <StartOver label="start over" />
        </div>
      </div>
    </div>
  )
}

/** Everything the hunt adds to the HUD: the greeting, the line, hot and cold by ear, and the ending */
export function Hunt({ warmth, hint }: { warmth: number; hint: string | null }) {
  useGreeting()
  useHuntClock()
  usePings(warmth)
  return <HuntLine hint={hint} />
}

/** Up over the middle of the screen, apart from the row of pills */
export function HuntEnding() {
  const outside = useSceneStore((s) => s.place === 'world')
  return outside ? <EndCard /> : null
}

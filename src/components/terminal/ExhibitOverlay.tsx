'use client'

import React, { useEffect, useMemo } from 'react'
import { X, ExternalLink, Footprints, Trophy } from 'lucide-react'
import { duckTip, type ExhibitLink } from './exhibits'
import { useSceneStore } from './sceneStore'
import { closeCard } from './exhibitActions'
import { requestWalkLock } from './walkLock'
import { useTouchDevice } from './useTouchDevice'
import { thumbsLearned, useThumbHint } from './thumbHint'
import { walkPad } from './world/walkPad'
import { MousePointerClick } from 'lucide-react'

/** Tag pills and link buttons under the card body */
function CardFooter({ tags, links, numbered }: { tags?: string[]; links?: ExhibitLink[]; numbered?: boolean }) {
  return (
    <>
      {tags && tags.length > 0 && (
        <div className="flex flex-wrap gap-1.5 mb-3">
          {tags.map((tag) => (
            <span key={tag} className="px-2 py-0.5 text-[10px] rounded-full bg-terminal/10 text-terminal border border-terminal/20">
              {tag}
            </span>
          ))}
        </div>
      )}
      {links && links.length > 0 && (
        <div className="flex flex-wrap gap-2">
          {links.map((link, i) => (
            <a
              key={link.href}
              href={link.href}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs rounded-sm text-terminal border border-terminal/40 hover:bg-terminal hover:text-black transition"
            >
              <ExternalLink size={12} />
              {numbered && <span className="text-gray-500">[{i + 1}]</span>}
              {link.label}
            </a>
          ))}
        </div>
      )}
    </>
  )
}

/** Info card for the open exhibit; closes on Esc, the × or clicking the backdrop (orbit mode) */
export function ExhibitCard() {
  const focused = useSceneStore((s) => s.focusedExhibit)
  const exhibits = useSceneStore((s) => s.exhibits)
  const walk = useSceneStore((s) => s.walk)
  const touch = useTouchDevice()
  const exhibit = exhibits.find((e) => e.id === focused)
  const tip = useMemo(() => (focused === 'duck' ? duckTip() : null), [focused])

  // Q closes the card (and is not typed into the terminal); Esc too when the browser
  // passes it on — in fullscreen or pointer lock the browser keeps Esc for itself
  useEffect(() => {
    if (!focused || walk) return
    const onKey = (e: KeyboardEvent) => {
      if (e.code !== 'Escape' && e.code !== 'KeyQ') return
      e.stopImmediatePropagation()
      e.preventDefault()
      closeCard()
    }
    window.addEventListener('keydown', onKey, true)
    return () => window.removeEventListener('keydown', onKey, true)
  }, [focused, walk])

  if (!exhibit) return null
  const lines = tip ? [tip] : exhibit.lines

  return (
    <div
      className={`absolute z-30 ${walk ? 'right-4 bottom-14 max-w-sm' : 'inset-0 flex items-end justify-end p-4 sm:p-6'}`}
      onClick={walk ? undefined : closeCard}
    >
      <div
        className="w-full max-w-md max-h-[55%] sm:max-h-full overflow-y-auto bg-black/90 backdrop-blur border border-terminal/50 rounded-lg p-4 font-mono shadow-lg shadow-terminal/10"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-3 mb-2">
          <div>
            <h3 className="text-base text-white">{exhibit.title}</h3>
            {exhibit.subtitle && <p className="text-xs text-gray-500 mt-0.5">{exhibit.subtitle}</p>}
          </div>
          <button onClick={closeCard} className="text-gray-500 hover:text-terminal transition" title="Close (Q)">
            <X size={16} />
          </button>
        </div>
        {lines.length > 0 && (
          <ul className="space-y-1.5 text-sm text-gray-300 mb-3">
            {lines.map((line) => (
              <li key={line} className="flex gap-2">
                <span className="text-terminal shrink-0">›</span>
                <span>{line}</span>
              </li>
            ))}
          </ul>
        )}
        <CardFooter tags={exhibit.tags} links={exhibit.links} numbered={walk} />
        <p className="mt-3 text-[10px] text-gray-600">
          {walk ? 'E or Q — back to walking · 1-4 open links' : touch ? 'Tap away — back to the desk' : 'Q or click away — back to the desk'}
        </p>
      </div>
    </div>
  )
}

/** The walking stick is held over, which is walking even with the thumb still */
const stickHeld = () => Math.hypot(walkPad.x, walkPad.y) > 0.2

/** Crosshair plus movement hints while walking; names the exhibit you are facing */
export function WalkHud() {
  const walk = useSceneStore((s) => s.walk)
  const near = useSceneStore((s) => s.nearExhibit)
  const exhibits = useSceneStore((s) => s.exhibits)
  const pointed = useSceneStore((s) => s.pointedAt)
  const touch = useTouchDevice()
  const outside = useSceneStore((s) => s.place === 'world')
  const locked = useSceneStore((s) => s.pointerLocked)
  const cardOpen = useSceneStore((s) => s.focusedExhibit !== null)
  // The map outdoors covers the view, and its last line would lie on this one on a small phone
  const map = useSceneStore((s) => s.map && s.place === 'world')
  // On a phone the words on the thumbs fade once both have been used, or after a while
  const travelling = useSceneStore((s) => s.travelling)
  const thumbHint = useThumbHint(walk && touch && !travelling, stickHeld)
  const hint = !map && (thumbHint || !touch)
  if (!walk) return null
  const target = pointed ?? exhibits.find((e) => e.id === near)?.title
  return (
    <div className="absolute inset-0 z-20 pointer-events-none">
      {!locked && !cardOpen && !touch && (
        <button
          onClick={requestWalkLock}
          className="absolute inset-0 pointer-events-auto flex flex-col items-center justify-center gap-2 bg-black/40 font-mono text-white cursor-pointer"
        >
          <MousePointerClick size={28} className="text-terminal" />
          <span className="text-sm">Click to look around</span>
          <span className="text-[10px] text-gray-400">WASD to walk · E to use things · Q for the terminal</span>
        </button>
      )}
      <div className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 w-3 h-3 rounded-full border border-terminal/80" />
      {/* Outdoors a thumb has a button with the same words on it, so the label would only cover the view */}
      {target && !(touch && outside) && (
        <div className="absolute left-1/2 top-1/2 max-w-[calc(50%-1.5rem)] sm:max-w-none translate-x-4 translate-y-3 px-2 py-1 font-mono text-xs bg-black/80 border border-terminal/50 rounded-sm text-white sm:whitespace-nowrap">
          <span className="text-terminal">[E]</span> {target}
        </div>
      )}
      {!map && (
        <div data-walk-hint={hint ? 'shown' : thumbsLearned() ? 'faded: walked and looked' : 'faded'} className={`absolute bottom-4 left-1/2 -translate-x-1/2 px-3 py-1.5 font-mono text-[10px] text-gray-400 bg-black/70 border border-neutral-800 rounded-full whitespace-nowrap transition-opacity duration-1000 ${hint ? 'opacity-100' : 'opacity-0'}`}>
          <Footprints size={10} className="inline mr-1 text-terminal" />
          {touch ? 'left thumb walks · right thumb looks' : `WASD move · shift run · space jump · E use${outside ? ' · F snowball · M map' : ' · hold to pick up, let go to throw'} · Esc terminal`}
        </div>
      )}
    </div>
  )
}

/** "Found 3/12" pill; turns gold once everything has been inspected */
export function DiscoveryCounter() {
  const exhibits = useSceneStore((s) => s.exhibits)
  const discovered = useSceneStore((s) => s.discovered)
  if (exhibits.length === 0) return null
  const found = exhibits.filter((e) => discovered.includes(e.id)).length
  const done = found >= exhibits.length
  return (
    <span
      className={`inline-flex items-center gap-1 px-2 py-0.5 font-mono text-[10px] rounded-full border ${
        done ? 'border-yellow-500/60 text-yellow-400 bg-yellow-500/10' : 'border-neutral-800 text-gray-500'
      }`}
      title={done ? 'You found everything in the room' : 'Things in the room you have inspected'}
    >
      <Trophy size={10} />
      {found}/{exhibits.length}
    </span>
  )
}

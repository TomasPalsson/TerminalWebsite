'use client'

import React, { useMemo } from 'react'

const GOLD = '#ffc933'
/** Repeatable pseudo-random 0..1 from two numbers: the fountain looks the same every time, and renders stay pure */
const hash = (i: number, k: number) => {
  const x = Math.sin(i * 127.1 + k * 311.7) * 43758.5453
  return x - Math.floor(x)
}

/** The big chest on screen: violet body, gold bands, a lock. `open` lifts the lid and lets the light out. */
export function ChestArt({ open }: { open: boolean }) {
  return (
    <svg viewBox="0 0 200 170" className="h-56 w-64 overflow-visible" style={{ filter: 'drop-shadow(0 0 22px rgb(255 201 51 / 0.55))' }}>
      <defs>
        <linearGradient id="chest-body" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#6d45d6" />
          <stop offset="1" stopColor="#2a1670" />
        </linearGradient>
        <linearGradient id="chest-light" x1="0" y1="1" x2="0" y2="0">
          <stop offset="0" stopColor="#fff6c2" stopOpacity="0.95" />
          <stop offset="1" stopColor="#ffd24a" stopOpacity="0" />
        </linearGradient>
      </defs>
      {open && <polygon points="30,86 170,86 230,-160 -30,-160" fill="url(#chest-light)" />}
      <rect x="20" y="86" width="160" height="70" rx="8" fill="url(#chest-body)" stroke={GOLD} strokeWidth="4" />
      <rect x="46" y="86" width="16" height="70" fill={GOLD} />
      <rect x="138" y="86" width="16" height="70" fill={GOLD} />
      {open && <rect x="24" y="84" width="152" height="10" fill="#fff6c2" />}
      <g style={{ transformOrigin: '20px 86px', transform: open ? 'translateY(-26px) rotate(-24deg)' : 'none', transition: 'transform 220ms cubic-bezier(0.2, 1.6, 0.4, 1)' }}>
        <path d="M20 86 Q20 26 100 26 Q180 26 180 86 Z" fill="url(#chest-body)" stroke={GOLD} strokeWidth="4" />
        <path d="M46 86 Q46 32 62 29 L62 86 Z M138 86 L138 29 Q154 32 154 86 Z" fill={GOLD} />
      </g>
      {!open && (
        <g>
          <rect x="86" y="74" width="28" height="34" rx="5" fill={GOLD} stroke="#fff2b0" strokeWidth="2" />
          <circle cx="100" cy="88" r="5" fill="#2a1670" />
          <rect x="98" y="88" width="4" height="12" fill="#2a1670" />
        </g>
      )}
    </svg>
  )
}

/** A fountain of coins from the chest's mouth, each with its own arc, spin and delay */
export function CoinFountain({ n = 46 }: { n?: number }) {
  const coins = useMemo(
    () => Array.from({ length: n }, (_, i) => ({
      dx: (hash(i, 1) - 0.5) * 760, up: -(260 + hash(i, 2) * 280), delay: (i / n) * 900 + hash(i, 3) * 120, size: 14 + hash(i, 4) * 12,
    })),
    [n],
  )
  return (
    <div className="pointer-events-none absolute left-1/2 top-[42%]">
      {coins.map((c, i) => (
        <span
          key={i}
          className="chest-coin absolute rounded-full"
          style={{ ['--dx' as string]: `${c.dx}px`, ['--up' as string]: `${c.up}px`, animationDelay: `${c.delay}ms`, width: c.size, height: c.size,
            background: 'radial-gradient(circle at 35% 30%, #fff8c4 0 18%, #ffd24a 40%, #d79a10 100%)', boxShadow: '0 0 10px #ffc933, inset 0 0 0 2px #b97d06' }}
        />
      ))}
    </div>
  )
}

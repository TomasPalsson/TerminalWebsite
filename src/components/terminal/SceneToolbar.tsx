'use client'

import React from 'react'
import { Monitor, Zap, ZapOff, Volume2, VolumeX, Lightbulb, LightbulbOff, Power, Footprints, PartyPopper, Clapperboard, Disc3, Gamepad2, Mountain } from 'lucide-react'
import { sceneStore, useSceneStore } from './sceneStore'
import { togglePower } from './touch/things'
import { sitAtTelevision } from './games/pad'
import { goOutside } from './world/WorldOverlay'
import { useTouchDevice } from './useTouchDevice'

const toggleButton = (active: boolean) =>
  `flex items-center gap-1.5 px-2 py-1 font-mono text-[10px] rounded border transition ${
    active
      ? 'border-terminal/50 text-terminal bg-terminal/10'
      : 'border-neutral-700 text-gray-500 hover:text-terminal hover:border-terminal/50'
  }`

/** Title bar with the scene's switches; they scroll sideways when the screen is narrow */
function Header({ children }: { children?: React.ReactNode }) {
  return (
    <div className="flex items-center justify-between gap-4 px-3 sm:px-4 py-2 sm:py-3 bg-neutral-900/95 border-b border-neutral-800 z-10">
      <div className="hidden md:flex items-center gap-3">
        <div className="flex items-center justify-center w-8 h-8 rounded-lg bg-terminal/10 border border-terminal/30">
          <Monitor size={16} className="text-terminal" />
        </div>
        <div>
          <div className="flex items-center gap-2">
            <span className="font-mono text-sm text-white">3d terminal</span>
            <span className="font-mono text-xs text-gray-600">—</span>
            <span className="font-mono text-xs text-gray-500">retro</span>
          </div>
          <p className="font-mono text-[10px] text-gray-600 mt-0.5">
            watch the <span className="text-terminal">Film</span> · walk around with <span className="text-terminal">Explore</span> · click or throw anything · type <span className="text-terminal">scene help</span> for everything else
          </p>
        </div>
      </div>
      <div className="flex items-center gap-2 overflow-x-auto whitespace-nowrap">{children}</div>
    </div>
  )
}

function ModeButtons({ touch }: { touch: boolean }) {
  const walk = useSceneStore((s) => s.walk)
  const party = useSceneStore((s) => s.party)
  const film = useSceneStore((s) => s.film)
  const outside = useSceneStore((s) => s.place === 'world')
  const music = useSceneStore((s) => s.music)
  const game = useSceneStore((s) => s.game)
  return (
    <>
      {/* Walking needs a keyboard and a mouse to look around with */}
      {!touch && (
        <button onClick={() => sceneStore.toggle('walk')} className={toggleButton(walk)} title="Walk around the room (WASD + mouse, Q to leave)">
          <Footprints size={12} />
          {walk ? 'Exploring' : 'Explore'}
        </button>
      )}
      <button onClick={goOutside} className={toggleButton(outside)} title="Through the door, into the night">
        <Mountain size={12} />
        Outside
      </button>
      <button onClick={sceneStore.playFilm} className={toggleButton(film)} title="Sit back: two minutes indoors and out">
        <Clapperboard size={12} />
        Film
      </button>
      <button onClick={() => sitAtTelevision()} className={toggleButton(game)} title="Games on the television">
        <Gamepad2 size={12} />
        Games
      </button>
      <button onClick={() => sceneStore.toggle('music')} className={toggleButton(music)} title={music ? 'Lift the needle' : 'Put the record on'}>
        <Disc3 size={12} />
        Music
      </button>
      <button onClick={() => sceneStore.toggle('party')} className={toggleButton(party)} title="Party mode">
        <PartyPopper size={12} />
        Party
      </button>
    </>
  )
}

function RoomButtons() {
  const sound = useSceneStore((s) => s.sound)
  const lampOn = useSceneStore((s) => s.lampOn)
  const power = useSceneStore((s) => s.power)
  const effects = useSceneStore((s) => s.effects)
  return (
    <>
      <button onClick={() => sceneStore.toggle('sound')} className={toggleButton(sound)} title={sound ? 'Mute key clicks' : 'Unmute key clicks'}>
        {sound ? <Volume2 size={12} /> : <VolumeX size={12} />}
        Sound
      </button>
      <button onClick={() => sceneStore.toggle('lampOn')} className={toggleButton(lampOn)} title="Toggle the desk lamp">
        {lampOn ? <Lightbulb size={12} /> : <LightbulbOff size={12} />}
        Lamp
      </button>
      <button onClick={togglePower} className={toggleButton(power)} title={power ? 'Switch the monitor off' : 'Switch the monitor on'}>
        <Power size={12} />
        Power
      </button>
      <button onClick={() => sceneStore.toggle('effects')} className={toggleButton(effects)} title={effects ? 'Disable CRT effects (faster)' : 'Enable CRT effects'}>
        {effects ? <Zap size={12} /> : <ZapOff size={12} />}
        {effects ? 'Effects' : 'Performance'}
      </button>
      <a
        href="/terminal"
        className="flex items-center gap-1.5 px-2 py-1 font-mono text-[10px] rounded border border-neutral-800 text-gray-500 hover:text-terminal hover:border-terminal/50 transition"
      >
        2D Mode
      </a>
    </>
  )
}

/** Switches for walking, party, sound, lamp, monitor and effects */
export function SceneToolbar() {
  const touch = useTouchDevice()
  return (
    <Header>
      <ModeButtons touch={touch} />
      <RoomButtons />
    </Header>
  )
}

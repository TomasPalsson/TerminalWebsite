import React from 'react'
import Command from './Command'
import { GAMES, findGame } from '../terminal/games'
import { bestScores } from '../terminal/games/bestScores'
import { sitAtTelevision } from '../terminal/games/pad'
import { enterArena } from '../terminal/arena/enter'

/** `play root`: the survivor shooter behind the portal, not one of the television's games */
const ARENA_NAMES = ['root', 'arena', 'rootaccess']
const ARENA_LINE = 'Jacking into ROOT ACCESS: survive the swarm inside the machine'

/** Three to a row, each with your best score */
const listing = () => {
  const best = bestScores()
  const cells = GAMES.map((g) => `${g.id}${best[g.id] ? ` ${best[g.id]}` : ''}`.padEnd(18))
  return Array.from({ length: Math.ceil(cells.length / 3) }, (_, row) => cells.slice(row * 3, row * 3 + 3).join('').trimEnd())
}

export const PlayCommand: Command = {
  name: 'play',
  description: 'Games on the television in the 3D room',
  usage: (
    <div className="font-mono text-sm text-gray-400">
      <p className="text-terminal mb-2">Usage:</p>
      <p>play [game|list]</p>
      <p>play root <span className="text-gray-500">Jack into ROOT ACCESS: survive the swarm inside the machine</span></p>
    </div>
  ),
  args: [],
  plain: ([id]) => (ARENA_NAMES.includes(id) ? ARENA_LINE : id === 'list' || id === 'ls' ? [...listing(), '', 'play <name> starts one'].join('\n') : null),
  run: async ([id], context) => {
    if (id === 'list' || id === 'ls') return <pre className="font-mono text-sm text-gray-300">{listing().join('\n')}</pre>
    const arena = ARENA_NAMES.includes(id)
    const game = id && !arena ? findGame(id) : 'menu'
    if (!game) return <p className="font-mono text-sm text-red-400">No such game: {id}. Try play list.</p>
    if (!context.headless) {
      return (
        <p className="font-mono text-sm text-gray-300">
          The television is in the 3D room: open <a href="/blob" className="text-terminal hover:underline">/blob</a> and type play there.
        </p>
      )
    }
    if (ARENA_NAMES.includes(id)) {
      void enterArena()
      return <p className="font-mono text-sm text-terminal">{ARENA_LINE}</p>
    }
    sitAtTelevision(game)
    return <p className="font-mono text-sm text-gray-300">{game === 'menu' ? 'Picking a game' : `Playing ${game.title}`}</p>
  },
}

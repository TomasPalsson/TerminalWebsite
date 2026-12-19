import React from 'react'
import Command from './Command'
import { KeyPressContextType } from '../../context/KeypressedContext'
import { Box, AlertCircle, Check } from 'lucide-react'
import {
  sceneStore,
  CAMERA_PRESET_NAMES,
  SCREENSAVERS,
  type CameraPreset,
  type SceneState,
  type SceneToggle,
  type Screensaver,
} from '../terminal/sceneStore'
import { isTouchDevice } from '../terminal/useTouchDevice'
import { exhibitView } from '../terminal/exhibits'
import { activateExhibit } from '../terminal/exhibitActions'
import { takePhoto } from '../terminal/touch/photo'
import { tidyUp } from '../terminal/touch/TouchWorld'
import { goOutside } from '../terminal/world/WorldOverlay'
import { flyToMoon } from '../terminal/world/voyage'
import { persistColor } from '../../utils/colorPersistence'

/** Phosphor presets for `scene theme` */
export const THEMES: Record<string, string> = {
  green: '#22c55e',
  amber: '#ffb000',
  ice: '#7dd3fc',
  white: '#e5e7eb',
  pink: '#f472b6',
  purple: '#c084fc',
}

/** Subcommand → store key for the on/off toggles */
const TOGGLES: Record<string, SceneToggle> = {
  power: 'power',
  lamp: 'lampOn',
  fx: 'effects',
  effects: 'effects',
  sound: 'sound',
  spin: 'spin',
  props: 'props',
  walk: 'walk',
  explore: 'walk',
  lights: 'roomLights',
  party: 'party',
  disco: 'party',
  music: 'music',
  record: 'music',
  gravity: 'gravity',
  xray: 'xray',
  curtains: 'curtains',
  fairylights: 'fairyLights',
  floorlamp: 'floorLamp',
}

const CAMERA_ALIASES = ['cam', 'camera', 'view']
const GOTO_ALIASES = ['goto', 'go', 'inspect', 'open']

const onOff = (value: boolean) => (value ? 'on' : 'off')

/** Parses on/off/toggle; returns null for anything else */
export const parseSwitch = (arg: string | undefined, current: boolean): boolean | null => {
  if (arg === undefined || arg === 'toggle') return !current
  if (arg === 'on' || arg === '1' || arg === 'true') return true
  if (arg === 'off' || arg === '0' || arg === 'false') return false
  return null
}

const Ok = ({ children }: { children: React.ReactNode }) => (
  <div className="font-mono text-sm">
    <div className="inline-flex items-center gap-3 px-4 py-3 rounded-lg bg-neutral-900/50 border border-neutral-800">
      <Check size={14} className="text-terminal" />
      <span className="text-gray-200">{children}</span>
    </div>
  </div>
)

const Fail = ({ children }: { children: React.ReactNode }) => (
  <div className="font-mono text-sm">
    <div className="inline-flex items-center gap-2 px-4 py-3 rounded-lg bg-red-500/10 border border-red-500/30">
      <AlertCircle size={14} className="text-red-400" />
      <span className="text-red-400">{children}</span>
    </div>
  </div>
)

const Panel = ({ title, rows, footer }: { title: string; rows: [string, string][]; footer?: React.ReactNode }) => (
  <div className="font-mono text-sm">
    <div className="p-4 rounded-lg bg-neutral-900/50 border border-neutral-800">
      <div className="flex items-center gap-2 mb-3 pb-3 border-b border-neutral-800">
        <Box size={14} className="text-terminal" />
        <span className="text-white">{title}</span>
      </div>
      <div className="space-y-1">
        {rows.map(([key, value]) => (
          <p key={key}>
            <span className="text-gray-500">{key.padEnd(10)}</span>
            <span className="text-terminal">{value}</span>
          </p>
        ))}
      </div>
      {footer}
    </div>
  </div>
)

const Status = ({ state, headless }: { state: SceneState; headless: boolean }) => {
  const rows: [string, string][] = [
    ['camera', state.walk ? 'walking' : (state.cameraPreset ?? 'exhibit')],
    ['power', onOff(state.power)],
    ['lamp', onOff(state.lampOn)],
    ['lights', onOff(state.roomLights)],
    ['fx', onOff(state.effects)],
    ['sound', onOff(state.sound)],
    ['spin', onOff(state.spin)],
    ['props', onOff(state.props)],
    ['gravity', onOff(state.gravity)],
    ['party', onOff(state.party)],
    ['music', onOff(state.music)],
    ['xray', onOff(state.xray)],
    ['saver', state.screensaver],
    ['found', `${state.exhibits.filter((e) => state.discovered.includes(e.id)).length}/${state.exhibits.length}`],
  ]
  if (headless && state.fps > 0) rows.push(['fps', `${state.fps} (${state.quality} quality)`])
  return (
    <Panel
      title="3d scene"
      rows={rows}
      footer={
        !headless && (
          <p className="text-gray-500 text-xs mt-3">
            Settings apply to the 3D terminal — open <span className="text-terminal">/blob</span> to see them.
          </p>
        )
      }
    />
  )
}

/** `scene look`: everything in the room, ticked once inspected */
const Look = ({ state }: { state: SceneState }) => {
  if (state.exhibits.length === 0) return <Fail>The room is still loading — try again in a second.</Fail>
  const rows: [string, string][] = state.exhibits.map((e) => [e.id, `${state.discovered.includes(e.id) ? '✓ ' : '  '}${e.title}`])
  return <Panel title="in the room" rows={rows} footer={<p className="text-gray-500 text-xs mt-3">scene goto &lt;id&gt; flies to it and opens its card.</p>} />
}

const usage = (
  <div className="font-mono text-sm">
    <p className="text-terminal mb-2">Usage:</p>
    <p className="text-gray-400 mb-3">scene [command] [value]</p>
    <p className="text-terminal mb-2">Look around:</p>
    <div className="space-y-1 text-gray-400 mb-3">
      <p><span className="text-white">film</span> — Sit back: two minutes, indoors and out</p>
      <p><span className="text-white">outside</span> — Through the door, into the night</p>
      <p><span className="text-white">moon</span> — Take the rocket to the moon</p>
      <p><span className="text-white">look</span> — List everything in the room</p>
      <p><span className="text-white">goto &lt;id&gt;</span> — Fly to a thing and open its card</p>
      <p><span className="text-white">walk on|off</span> — First-person mode (WASD, mouse, E, Q to leave)</p>
      <p><span className="text-white">cam {CAMERA_PRESET_NAMES.join('|')}</span> — Fly the camera to a view</p>
    </div>
    <p className="text-terminal mb-2">Room:</p>
    <div className="space-y-1 text-gray-400 mb-3">
      <p><span className="text-white">power · lamp · lights · fx · sound · spin · props</span> on|off</p>
      <p><span className="text-white">music on|off</span> — The record on the sideboard</p>
      <p><span className="text-white">party on|off</span> — Disco lights and a chiptune</p>
      <p><span className="text-white">gravity on|off</span> — Off, and the desk floats away</p>
      <p><span className="text-white">xray on|off</span> — Wireframe everything</p>
      <p><span className="text-white">saver {SCREENSAVERS.join('|')}</span> — Screensaver on the CRT</p>
      <p><span className="text-white">theme {Object.keys(THEMES).join('|')}</span> — Phosphor colour</p>
      <p><span className="text-white">curtains · fairylights · floorlamp</span> on|off</p>
      <p><span className="text-white">tidy</span> — Put back what you threw about</p>
      <p><span className="text-white">photo</span> — Take a picture of the room</p>
      <p><span className="text-white">reset</span> — Back to defaults</p>
    </div>
    <p className="text-gray-500 text-xs">Omit the value to toggle. Run <span className="text-terminal">scene</span> alone for the current state.</p>
  </div>
)

const runCamera = (value: string | undefined) => {
  const preset = (value === 'reset' || value === undefined ? 'default' : value) as CameraPreset
  if (!CAMERA_PRESET_NAMES.includes(preset)) {
    return <Fail>Unknown view &quot;{value}&quot; — try {CAMERA_PRESET_NAMES.join(', ')}</Fail>
  }
  sceneStore.setCamera(preset)
  return <Ok>camera → {preset}</Ok>
}

const runGoto = (value: string | undefined, state: SceneState) => {
  const exhibit = state.exhibits.find((e) => e.id === value || e.id === `project-${value}`)
  if (!exhibit) return <Fail>Nothing called &quot;{value}&quot; here — scene look lists the room.</Fail>
  sceneStore.flyTo(exhibitView(exhibit))
  activateExhibit(exhibit.id)
  return <Ok>looking at {exhibit.title}</Ok>
}

const runTheme = (value: string | undefined) => {
  if (!value) return <Ok>themes: {Object.keys(THEMES).join(', ')} — or color set #hex</Ok>
  const hex = THEMES[value]
  if (!hex) return <Fail>Unknown theme &quot;{value}&quot; — try {Object.keys(THEMES).join(', ')}</Fail>
  persistColor(hex)
  return <Ok>theme {value} ({hex})</Ok>
}

const runSaver = (value: string | undefined) => {
  const saver = (value ?? 'matrix') as Screensaver
  if (!SCREENSAVERS.includes(saver)) return <Fail>Unknown screensaver &quot;{value}&quot; — try {SCREENSAVERS.join(', ')}</Fail>
  sceneStore.setState({ screensaver: saver })
  return <Ok>screensaver {saver}</Ok>
}

/** Two-column key/value rows for the CRT */
const columns = (rows: [string, string][], width = 27) =>
  rows
    .reduce<string[]>((lines, [key, value], i) => {
      const cell = `${key.padEnd(8)}${value}`
      if (i % 2 === 0) lines.push(cell.padEnd(width))
      else lines[lines.length - 1] += cell
      return lines
    }, [])
    .map((l) => l.trimEnd())

const PLAIN_HELP = [
  'scene <command> [value]',
  '',
  'film            two minutes, indoors and out',
  'outside         through the door, into the night',
  'moon            take the rocket to the moon',
  'look            list the room',
  'goto <id>       fly to it, open its card',
  'walk on|off     first person: WASD, mouse, E, Q',
  `cam <view>      ${CAMERA_PRESET_NAMES.join('|')}`,
  'power lamp lights fx sound spin props',
  'party music gravity xray  …on|off (omit to toggle)',
  `saver <name>    ${SCREENSAVERS.join('|')}`,
  `theme <name>    ${Object.keys(THEMES).join('|')}`,
  'curtains fairylights floorlamp',
  'tidy            put back what you threw',
  'photo           take a picture',
  'reset           back to defaults',
].join('\n')

const plainStatus = (state: SceneState) =>
  columns([
    ['camera', state.walk ? 'walking' : (state.cameraPreset ?? 'exhibit')],
    ['power', onOff(state.power)],
    ['lamp', onOff(state.lampOn)],
    ['lights', onOff(state.roomLights)],
    ['fx', onOff(state.effects)],
    ['sound', onOff(state.sound)],
    ['spin', onOff(state.spin)],
    ['props', onOff(state.props)],
    ['gravity', onOff(state.gravity)],
    ['party', onOff(state.party)],
    ['xray', onOff(state.xray)],
    ['saver', state.screensaver],
    ['found', `${state.exhibits.filter((e) => state.discovered.includes(e.id)).length}/${state.exhibits.length}`],
    ['fps', state.fps ? `${state.fps} (${state.quality})` : '-'],
  ]).join('\n')

const plainLook = (state: SceneState) =>
  state.exhibits.length === 0
    ? 'The room is still loading — try again in a second.'
    : [...state.exhibits.map((e) => `${state.discovered.includes(e.id) ? '*' : ' '} ${e.id.padEnd(26)}${e.title}`), '', 'scene goto <id> flies there'].join('\n')

export const SceneCommand: Command = {
  name: 'scene',
  description: 'Control the 3D room: walk around, fly to exhibits, lights, party mode…',
  usage,
  args: [],
  plain: (args: string[]) => {
    const [sub] = args
    const state = sceneStore.getState()
    if (!sub || sub === 'status') return plainStatus(state)
    if (sub === 'help') return PLAIN_HELP
    if (sub === 'look' || sub === 'ls') return plainLook(state)
    return null
  },
  run: async (args: string[], context: KeyPressContextType) => {
    const headless = !!context.headless
    const [sub, value] = args
    const state = sceneStore.getState()

    if (!sub || sub === 'status') return <Status state={state} headless={headless} />
    if (sub === 'help') return usage
    if (sub === 'look' || sub === 'ls') return <Look state={state} />
    if (CAMERA_ALIASES.includes(sub)) return runCamera(value)
    if (GOTO_ALIASES.includes(sub)) return runGoto(value, state)
    if (sub === 'saver' || sub === 'screensaver') return runSaver(value)
    if (sub === 'theme' || sub === 'phosphor') return runTheme(value)

    if (sub === 'film' || sub === 'tour') {
      sceneStore.playFilm()
      return <Ok>rolling — any key to leave</Ok>
    }

    if (sub === 'outside' || sub === 'out') {
      goOutside()
      return <Ok>mind the step</Ok>
    }

    if (sub === 'moon' || sub === 'rocket' || sub === 'space') {
      void flyToMoon()
      return <Ok>T-minus a few seconds — any key to fly home</Ok>
    }

    if (sub === 'tidy') {
      tidyUp()
      return <Ok>everything back in its place</Ok>
    }

    if (sub === 'photo') {
      takePhoto()
      return <Ok>click</Ok>
    }

    if (sub === 'reset') {
      tidyUp()
      sceneStore.reset()
      return <Ok>scene reset to defaults</Ok>
    }

    const key = TOGGLES[sub]
    if (key) {
      const next = parseSwitch(value, state[key])
      if (next === null) return <Fail>Expected on, off or toggle — got &quot;{value}&quot;</Fail>
      if (key === 'walk' && next && isTouchDevice()) return <Fail>Walking needs a keyboard and mouse — tap Tour instead</Fail>
      sceneStore.setState({ [key]: next })
      return <Ok>{sub} {onOff(next)}</Ok>
    }

    return <Fail>Unknown scene command &quot;{sub}&quot; — try scene help</Fail>
  },
}

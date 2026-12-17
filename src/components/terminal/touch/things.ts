import type { ModelName } from '../SceneModels'
import { sitAtTelevision } from '../games/pad'
import { reactions } from '../reactions'
import { sceneStore, SCREENSAVERS, type CameraGoal, type SceneToggle } from '../sceneStore'
import { playPowerOn } from '../../../utils/audio'
import { takeDoor } from '../world/place'
import { takePhoto } from './photo'
import type { Touch } from './touches'

const toggle = (key: SceneToggle) => () => sceneStore.toggle(key)
const bump = (key: keyof typeof reactions) => () => {
  reactions[key] += 1
}
const sitAt = (view: CameraGoal) => () => sceneStore.flyTo(view)

export function togglePower() {
  const next = !sceneStore.getState().power
  sceneStore.setState({ power: next })
  if (next && sceneStore.getState().sound) playPowerOn()
}

/** Each disk in the box is another screensaver; the last one is none */
function nextDisk() {
  const { screensaver } = sceneStore.getState()
  sceneStore.setState({ screensaver: SCREENSAVERS[(SCREENSAVERS.indexOf(screensaver) + 1) % SCREENSAVERS.length], power: true })
}

const television: Touch = { label: 'Television · play a game', act: () => sitAtTelevision(), fx: 'click' }

/** What happens when one of the models is touched. A model left out is only furniture. */
export const MODEL_TOUCH: Partial<Record<ModelName, Touch>> = {
  // On the desk
  encyclopedia: { label: 'Encyclopedia · 1911 edition, still right about most things', fx: 'page', motion: 'wobble', loose: true },
  horse: { label: 'Icelandic horse · has a fifth gait', fx: 'gallop', motion: 'hop', loose: true },
  frame_dark: { label: 'Photograph · straighten it', fx: 'tap', motion: 'wobble', loose: true },
  frame_light: { label: 'Photograph · straighten it', fx: 'tap', motion: 'wobble', loose: true },
  thermos: { label: 'Thermos · fill the mug', fx: 'pour', motion: 'nod', act: bump('pour'), loose: true },
  notebook: { label: 'Notebook · turn the page', fx: 'page', motion: 'hop', loose: true },
  notebook_closed: { label: 'Notebook · private', fx: 'page', motion: 'wobble', loose: true },
  spectacles: { label: 'Glasses · read the screen', fx: 'click', act: () => sceneStore.setCamera('close'), loose: true },
  pencil_cup: { label: 'Pencils · rattle them', fx: 'crunch', motion: 'shake', loose: true },
  watch: { label: 'Watch · wind it', fx: 'click', motion: 'spin', loose: true },
  multimeter: { label: 'Multimeter · check continuity', fx: 'beep', motion: 'shake', loose: true },
  circuit_board: { label: 'Circuit board · prod it', fx: 'beep', motion: 'hop', loose: true },
  screwdriver: { label: 'Screwdriver · give it a twirl', fx: 'whoosh', motion: 'spin', loose: true },
  croissant: { label: 'Croissant · take a bite', fx: 'crunch', motion: 'eat', loose: true },
  cine_camera: { label: 'Cine camera · roll the film', fx: 'drive', act: () => sceneStore.playFilm(), loose: true },
  camera: { label: 'Camera · take a picture', act: takePhoto, motion: 'hop', loose: true },
  cassette: { label: 'Cassette player · music on or off', fx: 'click', motion: 'shake', act: toggle('music'), loose: true },
  succulent: { label: 'Succulent · mind the spikes', fx: 'leaves', motion: 'wobble', loose: true },
  lamp: { label: 'Desk lamp · switch it', fx: 'click', act: toggle('lampOn') },
  // Around the room
  television,
  gamepad: { ...television, label: 'Gamepad · play a game', loose: true },
  pillow: { label: 'Pillow · plump it, or throw it', fx: 'whoosh', motion: 'hop', loose: true },
  sofa: { label: 'Sofa · sit down', fx: 'whoosh', act: sitAt({ position: [2.45, 0.22, 1.15], target: [-1.2, 0.55, 1.35] }), only: 'desk' },
  chair: { label: 'Armchair · sit by the fire', fx: 'whoosh', act: sitAt({ position: [1.5, 0.3, 3.7], target: [-0.4, -0.2, 5] }) },
  chess: { label: 'Chess · your move', fx: 'tap', motion: 'shake' },
  boombox: { label: 'Boombox · party', fx: 'click', motion: 'shake', act: toggle('party') },
  ukulele: { label: 'Ukulele · strum it', fx: 'strum', motion: 'wobble' },
  wall_phone: { label: 'Telephone · nobody answers', fx: 'phone', motion: 'shake' },
  alarm_clock: { label: 'Alarm clock · five more minutes', fx: 'alarm', motion: 'shake', loose: true },
  microscope: { label: 'Microscope · look closer', fx: 'click', motion: 'spin', loose: true },
  moon_rock: { label: 'Moon rock · gravity on or off', fx: 'fans', motion: 'spin', act: toggle('gravity') },
  vase: { label: 'Vase · careful', fx: 'clink', motion: 'wobble', loose: true },
  projector: { label: 'Projector · roll the film', fx: 'drive', act: () => sceneStore.playFilm() },
  suitcase: { label: 'Suitcase · always half packed', fx: 'click', motion: 'hop', loose: true },
  cardboard_box: { label: 'Box · cables, mostly', fx: 'thud', motion: 'shake', loose: true },
  plant: { label: 'Plant · rustle it', fx: 'leaves', motion: 'wobble' },
  pendant: { label: 'Ceiling lamp · switch it', fx: 'click', act: toggle('roomLights') },
  pipe_lamp: { label: 'Pipe lamp · tap it', fx: 'clink', motion: 'wobble' },
}

/** The things built in code */
export const TOUCH = {
  mug: { label: 'Mug · take a sip', fx: 'sip', motion: 'nod', act: bump('sip'), loose: true },
  floppies: { label: 'Floppy disks · try the next one', fx: 'drive', motion: 'hop', act: nextDisk, loose: true },
  note: { label: 'Note · type help', fx: 'page', motion: 'wobble', act: () => sceneStore.setCamera('close'), loose: true },
  printout: { label: 'Printout · compiles on paper', fx: 'page', motion: 'hop', loose: true },
  mouse: { label: 'Mouse · click', fx: 'click', motion: 'hop' },
  headphones: { label: 'Headphones · music on or off', fx: 'click', motion: 'wobble', act: toggle('music') },
  scope: { label: 'Oscilloscope · next signal', fx: 'beep', act: bump('scope') },
  power: { label: 'Monitor · power', fx: 'click', act: togglePower },
  unit: { label: 'Computer · make it think', fx: 'drive', act: bump('screen'), only: 'desk' },
  sit: { label: 'Computer · sit down at the terminal', fx: 'click', act: () => sceneStore.setCamera('default'), only: 'walk' },
  record: { label: 'Record player · music on or off', fx: 'click', act: toggle('music') },
  curtains: { label: 'Curtains · draw them', fx: 'curtain', act: toggle('curtains') },
  ivy: { label: 'Pothos · rustle it', fx: 'leaves' },
  rack: { label: 'Server rack · send it some work', fx: 'fans', act: bump('rack') },
  stove: { label: 'Stove · put a log on', fx: 'flare', act: bump('stove') },
  kettle: { label: 'Kettle · whistle', fx: 'whistle', motion: 'shake' },
  door: { label: 'Door · go outside', fx: 'knock', act: takeDoor },
  fairyLights: { label: 'String lights · switch them', fx: 'click', act: toggle('fairyLights') },
  floorLamp: { label: 'Floor lamp · switch it', fx: 'click', act: toggle('floorLamp') },
  window: { label: 'Sky · wish on a star', fx: 'chime', act: bump('sky') },
} satisfies Record<string, Touch>

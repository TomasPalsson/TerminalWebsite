import * as THREE from 'three'

/**
 * Space, laid out once. It stands far off to the side of the world (whose places go quiet with distance), and is
 * small: an Earth of 110 m and a moon of 80 m, so all of it fits inside the camera's 1.6 km of sight.
 */
export const ORIGIN = new THREE.Vector3(6000, 3000, 6000)
export const EARTH = { at: ORIGIN.clone(), r: 110 }
export const MOON = { at: ORIGIN.clone().add(new THREE.Vector3(420, 60, -620)), r: 80 }

const toEarth = EARTH.at.clone().sub(MOON.at).normalize()
const sky = new THREE.Vector3(0, 1, 0).addScaledVector(toEarth, -toEarth.y).normalize()
/** Up, where the rocket lands: tipped 65° from the Earth, so the Earth hangs 25° above the horizon there */
export const UP = toEarth.clone().multiplyScalar(Math.cos(1.134)).addScaledVector(sky, Math.sin(1.134)).normalize()
/** Along the ground towards the Earth, and to the right of that */
export const AHEAD = toEarth.clone().addScaledVector(UP, -toEarth.dot(UP)).normalize()
export const SIDE = new THREE.Vector3().crossVectors(AHEAD, UP).normalize()
export const SITE = MOON.at.clone().addScaledVector(UP, MOON.r)

/** The point on the moon's surface under a spot near the landing site, and which way is up there */
export function onMoon(ahead: number, side: number, lift = 0) {
  const p = SITE.clone().addScaledVector(AHEAD, ahead).addScaledVector(SIDE, side)
  const up = p.sub(MOON.at).normalize()
  return { at: MOON.at.clone().addScaledVector(up, MOON.r + lift), up }
}

/** Where things stand on the moon */
export const LANDING = onMoon(3, -7)
export const MONUMENT = onMoon(6, 0)
export const FLAG = onMoon(4.2, 2.4)

/** Which way, seen from the landing site: `az` round from the Earth, `el` up from the ground, in radians */
export const skyward = (az: number, el: number) =>
  new THREE.Vector3().addScaledVector(AHEAD, Math.cos(el) * Math.cos(az)).addScaledVector(SIDE, Math.cos(el) * Math.sin(az)).addScaledVector(UP, Math.sin(el))

/** The sun, low behind the visitor's right shoulder on the moon: it lights the slab's face and the ground */
export const SUN = skyward(2.4, 0.5)

/** From near the Earth out to above the landing site */
export const FLIGHT = new THREE.CubicBezierCurve3(
  EARTH.at.clone().add(new THREE.Vector3(30, 70, 140)),
  EARTH.at.clone().add(new THREE.Vector3(170, 260, -120)),
  LANDING.at.clone().addScaledVector(LANDING.up, 260).addScaledVector(AHEAD, 120),
  LANDING.at.clone().addScaledVector(LANDING.up, 40),
)

type Stroke = [number, number][]
/** TÓMAS, drawn in a 4 × 6 box a letter, as lines from star to star */
const LETTERS: Stroke[][] = [
  [[[0, 6], [2, 6], [4, 6]], [[2, 6], [2, 3], [2, 0]]],
  [[[1, 0], [3, 0], [4, 1.5], [4, 4.5], [3, 6], [1, 6], [0, 4.5], [0, 1.5], [1, 0]], [[1.8, 6.9], [2.8, 7.9]]],
  [[[0, 0], [0, 6], [2, 3], [4, 6], [4, 0]]],
  [[[0, 0], [2, 6], [4, 0]], [[1, 3], [3, 3]]],
  [[[4, 5.5], [3, 6], [1, 6], [0, 4.5], [1, 3], [3, 3], [4, 1.5], [3, 0], [1, 0], [0, 0.5]]],
]

/** The name in the sky, round a middle direction: the stars, and the lines that join them */
export function constellation(middle: THREE.Vector3, radius: number, unit: number) {
  const right = new THREE.Vector3().crossVectors(middle, UP).normalize()
  const up = new THREE.Vector3().crossVectors(right, middle).normalize()
  const width = LETTERS.length * 6 - 2
  const place = ([x, y]: [number, number], letter: number) =>
    middle.clone().multiplyScalar(radius).addScaledVector(right, (letter * 6 + x - width / 2) * unit * radius).addScaledVector(up, (y - 3.5) * unit * radius)
  const stars: THREE.Vector3[] = []
  const lines: THREE.Vector3[] = []
  LETTERS.forEach((strokes, letter) =>
    strokes.forEach((stroke) => {
      stroke.forEach((p, i) => {
        stars.push(place(p, letter))
        if (i > 0) lines.push(place(stroke[i - 1], letter), place(p, letter))
      })
    }),
  )
  return { stars, lines }
}

const MONO = "'JetBrains Mono', ui-monospace, Menlo, monospace"

/** Draws on a canvas texture now, and again once the terminal font has loaded, so it is never left in a serif */
function lettered(width: number, height: number, paint: (g: CanvasRenderingContext2D) => void): THREE.CanvasTexture {
  const canvas = Object.assign(document.createElement('canvas'), { width, height })
  const g = canvas.getContext('2d')!
  const texture = new THREE.CanvasTexture(canvas)
  texture.colorSpace = THREE.SRGBColorSpace
  texture.anisotropy = 8
  paint(g)
  void document.fonts?.load(`40px ${MONO}`).then(() => {
    paint(g)
    texture.needsUpdate = true
  })
  return texture
}

/** The monolith's face: a terminal, glowing green */
export function monumentTexture(): THREE.CanvasTexture {
  const lines: [string, number, string][] = [
    ['$ whoami', 34, '#22c55e'],
    ['Tómas Ari', 62, '#e6fff0'],
    ['Pálsson', 62, '#e6fff0'],
    ['', 20, ''],
    ['made this world', 32, '#22c55e'],
    ['and this moon.', 32, '#22c55e'],
    ['', 20, ''],
    ['$ ls ~/worlds', 30, '#22c55e'],
    ['earth moon next▌', 30, '#e6fff0'],
  ]
  return lettered(512, 1024, (g) => {
    g.fillStyle = '#020403'
    g.fillRect(0, 0, 512, 1024)
    g.textBaseline = 'top'
    g.shadowColor = '#22c55e'
    g.shadowBlur = 16
    let y = 120
    for (const [text, size, color] of lines) {
      g.font = `600 ${size}px ${MONO}`
      g.fillStyle = color
      if (text) g.fillText(text, 40, y)
      y += size * 1.6
    }
  })
}

/** The flag: a prompt on black */
export function flagTexture(): THREE.CanvasTexture {
  return lettered(512, 320, (g) => {
    g.fillStyle = '#050806'
    g.fillRect(0, 0, 512, 320)
    g.strokeStyle = '#22c55e'
    g.lineWidth = 10
    g.strokeRect(14, 14, 484, 292)
    g.fillStyle = '#22c55e'
    g.textBaseline = 'middle'
    g.font = `bold 150px ${MONO}`
    g.fillText('>_', 60, 160)
    g.font = `bold 64px ${MONO}`
    g.fillText('TAP', 310, 165)
  })
}

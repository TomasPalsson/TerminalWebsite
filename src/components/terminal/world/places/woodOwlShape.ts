import * as THREE from 'three'
import { MeshBuilder, lerp, mixRgb, noise3, revolve, rgb, smooth, sweep, type Ring, type V3 } from './woodMesh'

const BACK = rgb('#3b2a1c')
const BUFF = rgb('#a98b5c')
const DARK = rgb('#1a120c')
const FACE = rgb('#d6c7a6')
const HORN = rgb('#2f271d')
const AMBER = rgb('#ffb21a')
const BLACK = rgb('#020202')

/** An ellipsoid standing on y from 0 to `len` */
function spindle(len: number, r: number, c: V3): Ring[] {
  return [
    { r: 0, y: 0, c },
    { r: r * 0.6, y: len * 0.14, c },
    { r: r, y: len * 0.42, c },
    { r: r * 0.72, y: len * 0.74, c },
    { r: 0, y: len, c },
  ]
}

/** One revolved piece, shaped and set where it belongs, ready to be taken into a mesh */
function piece(rings: Ring[], sides: number, shape: (g: THREE.BufferGeometry) => void): THREE.BufferGeometry {
  const b = new MeshBuilder()
  revolve(b, rings, sides)
  const g = b.build()
  shape(g)
  return g
}

/** Colours a body by where it faces: buff and barred in front, dark brown and streaked behind */
function plumage(g: THREE.BufferGeometry, bars: number) {
  const { position, normal, color } = g.attributes
  for (let i = 0; i < position.count; i++) {
    const front = smooth(-0.1, 0.55, normal.getZ(i))
    const [x, y, z] = [position.getX(i), position.getY(i), position.getZ(i)]
    let c = mixRgb(BACK, BUFF, front * 0.8)
    const streak = noise3(x * 70, y * 30, z * 70)
    c = mixRgb(c, DARK, smooth(0.5, 0.78, streak) * 0.6)
    // Breast streaks run down the front, bars cross the back
    const lines = Math.max(0, Math.sin(Math.atan2(x, z) * 16 + noise3(x * 20, y * 8, z * 20) * 4))
    c = mixRgb(c, DARK, smooth(0.5, 0.85, lines) * front * 0.7 * (bars > 0 ? 1 : 0))
    c = mixRgb(c, DARK, Math.max(0, Math.sin(y * bars)) * (1 - front) * 0.25)
    color.setXYZ(i, ...c)
  }
}

/** Body, tail and feet: what stays when the wings open */
export function owlBody(): THREE.BufferGeometry {
  const b = new MeshBuilder()
  const belly = piece(spindle(0.3, 0.115, BUFF), 12, (g) => {
    g.scale(0.95, 1, 0.9)
    g.rotateX(0.12)
    plumage(g, 95)
  })
  b.append(belly)
  const tail = piece(spindle(0.2, 0.04, BACK), 5, (g) => {
    g.scale(1.3, 1, 0.4)
    g.rotateX(-2.6)
    g.translate(0, 0.07, -0.09)
    plumage(g, 160)
  })
  b.append(tail)
  for (const x of [-0.03, 0.03]) {
    const foot = piece(spindle(0.07, 0.022, BUFF), 6, (g) => {
      g.rotateX(Math.PI / 2 + 0.2)
      g.translate(x, 0.03, 0.045)
    })
    b.append(foot)
    for (const t of [-1, 0, 1]) {
      sweep(b, [[x + t * 0.012, 0.012, 0.075], [x + t * 0.018, 0.006, 0.105]], [0.006, 0.003], 4, () => HORN)
    }
  }
  b.append(owlFolded())
  return b.build()
}

/** Wings held against the sides */
function owlFolded(): THREE.BufferGeometry {
  const b = new MeshBuilder()
  for (const side of [-1, 1]) {
    const wing = piece(spindle(0.27, 0.05, BACK), 8, (g) => {
      g.scale(0.55, 1, 1)
      g.rotateX(-1.78)
      g.rotateZ(side * -0.1)
      g.translate(side * 0.095, 0.2, 0.0)
      plumage(g, 130)
    })
    b.append(wing)
  }
  return b.build()
}

/** Head about a neck at the origin: the round skull, pale face discs, a small hooked beak and two tufts */
export function owlHead(): THREE.BufferGeometry {
  const b = new MeshBuilder()
  const skull = piece(
    [
      { r: 0, y: -0.02, c: BUFF },
      { r: 0.075, y: 0, c: BUFF },
      { r: 0.105, y: 0.05, c: BACK },
      { r: 0.105, y: 0.1, c: BACK },
      { r: 0.07, y: 0.15, c: BACK },
      { r: 0, y: 0.17, c: BACK },
    ],
    14,
    (g) => {
      g.scale(1.2, 1, 0.95)
      plumage(g, 0)
    }
  )
  b.append(skull)
  for (const x of [-0.047, 0.047]) {
    const disc = piece([{ r: 0.056, y: 0, c: DARK }, { r: 0.05, y: 0.006, c: FACE }, { r: 0, y: 0.018, c: FACE }], 12, (g) => {
      g.rotateX(Math.PI / 2)
      g.rotateY(-x * 2.4)
      g.translate(x, 0.085, 0.075)
    })
    b.append(disc)
    const tuft = piece(spindle(0.078, 0.014, BACK), 5, (g) => {
      g.rotateZ(-x * 5)
      g.translate(x * 1.35, 0.14, 0.01)
    })
    b.append(tuft)
  }
  const beak = piece([{ r: 0.016, y: 0, c: HORN }, { r: 0.008, y: 0.02, c: HORN }, { r: 0, y: 0.032, c: HORN }], 6, (g) => {
    g.rotateX(Math.PI / 2 + 0.5)
    g.translate(0, 0.062, 0.092)
  })
  b.append(beak)
  return b.build()
}

/** The eyes alone, so they can close; amber with a black pupil. Built about their own middle. */
export function owlEyes(): THREE.BufferGeometry {
  const b = new MeshBuilder()
  for (const x of [-0.047, 0.047]) {
    const dome = (rings: Ring[], z: number) =>
      piece(rings, 10, (g) => {
        g.rotateX(Math.PI / 2)
        g.translate(x, 0, z)
      })
    b.append(dome([{ r: 0.026, y: 0, c: AMBER }, { r: 0.022, y: 0.01, c: AMBER }, { r: 0, y: 0.018, c: AMBER }], 0.09))
    b.append(dome([{ r: 0.012, y: 0, c: BLACK }, { r: 0.009, y: 0.003, c: BLACK }, { r: 0, y: 0.006, c: BLACK }], 0.108))
  }
  return b.build()
}

/** One wing spread: a broad blade, barred, with the long fingers of the primaries at its end. Reaches along +x. */
export function owlWing(): THREE.BufferGeometry {
  const b = new MeshBuilder()
  const chord = [0.15, 0.18, 0.17, 0.14, 0.1]
  const rows = chord.map((w, i) => {
    const x = (i / 4) * 0.4
    const c = mixRgb(BACK, DARK, smooth(0.5, 1, i / 4) * 0.7 + (i % 2) * 0.1)
    return [b.vert([x, 0, 0.04], c), b.vert([x, -0.01, 0.04 - w * 0.45], c), b.vert([x, -0.02, 0.04 - w], mixRgb(c, BUFF, 0.25))]
  })
  for (let i = 0; i < rows.length - 1; i++) {
    b.quad(rows[i][0], rows[i + 1][0], rows[i + 1][1], rows[i][1])
    b.quad(rows[i][1], rows[i + 1][1], rows[i + 1][2], rows[i][2])
  }
  for (let f = 0; f < 5; f++) {
    // The primaries splay at the tip
    const [x0, z0] = [0.3 + f * 0.022, 0.04 - 0.1 - f * 0.012]
    const len = lerp(0.12, 0.17, 1 - Math.abs(f - 1.5) / 3)
    const a = b.vert([x0 - 0.012, -0.02, z0], DARK)
    const c = b.vert([x0 + 0.012, -0.02, z0], DARK)
    const tip = b.vert([x0 + 0.05 + f * 0.02, -0.03 - f * 0.004, z0 - len], BACK)
    b.tri(a, c, tip)
  }
  return b.build()
}

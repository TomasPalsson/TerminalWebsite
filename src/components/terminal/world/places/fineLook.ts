import * as THREE from 'three'
import type { Part } from '../../room/geometry'
import type { Scans } from '../scans'
import { stoneLook } from './stoneLook'
import { mergeKinds } from './stoneSurface'

/**
 * What the small things are made of besides the stone, timber and iron of stoneLook.ts: the telescope, the sledge,
 * the signpost and the snowmen. Numbered between the farm's surfaces and the lighthouse's, where stoneLook.ts lays
 * nothing on, so the shader below does. `aLook.xy` is each corner's place along and round its piece, in metres.
 * brass: turned brass, tarnished, bright where hands go. enamel: painted steel, the paint chipped to rusting metal.
 * steel: bare steel, worn bright. glass: a lens that shows the sky. knit: wool in rows of stitches, striped.
 * packed: snow rolled into a ball. sign: a board with names cut in and painted (its place on the picture of names).
 * twig: a branch or a stump in its bark (`aLook.xy` in copies of the bark's picture). rope: three strands of hemp laid together.
 */
export const FINE = { brass: 8, enamel: 9, steel: 10, glass: 11, knit: 12, packed: 13, sign: 14, twig: 15, rope: 16 } as const
export type Fine = keyof typeof FINE

/** Says these parts are one of the surfaces above */
export function fine<T extends Part | Part[]>(name: Fine, parts: T): T {
  ;[parts].flat().forEach((p) => {
    Object.assign(p.shape.userData, { fine: name, look: 'smooth' })
  })
  return parts
}

/** Stretches a shape's unwrapping to metres: `along` for a whole turn of its first number, `round` of its second */
export function metred<T extends THREE.BufferGeometry>(shape: T, along: number, round: number): T {
  const uv = shape.attributes.uv
  for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * along, uv.getY(i) * round)
  return shape
}

type V3 = [number, number, number]

/**
 * A soft round length through the given points, unwrapped along and round itself: in metres for wool, and for rope
 * (`turns`) in turns round it, which is how its strands are counted.
 */
export function cord(points: V3[], radius: number, { sides = 8, segments = points.length * 8, turns = false } = {}): THREE.BufferGeometry {
  const curve = new THREE.CatmullRomCurve3(points.map((p) => new THREE.Vector3(...p)))
  return metred(new THREE.TubeGeometry(curve, segments, radius, sides), curve.getLength(), turns ? 1 : Math.PI * 2 * radius)
}

/** Metres one copy of the wood picture covers, as on the farm */
const WOOD_COVER = 0.6

/** A bent rail of timber through the given points, the grain following it round every bend */
export function rail(points: V3[], radius: number, sides = 8, segments = points.length * 8): THREE.BufferGeometry {
  const curve = new THREE.CatmullRomCurve3(points.map((p) => new THREE.Vector3(...p)))
  const g = new THREE.TubeGeometry(curve, segments, radius, sides)
  const uv = g.attributes.uv
  for (let i = 0; i < uv.count; i++) uv.setXY(i, (uv.getY(i) * Math.PI * 2 * radius) / WOOD_COVER, (uv.getX(i) * curve.getLength()) / WOOD_COVER)
  Object.assign(g.userData, { look: 'wood', grained: true })
  return g
}

/**
 * A branch through the given points, `thick` where it starts and `thin` at its tip, its bark running along it: one
 * copy of the bark's picture round it, and as much along it as keeps the furrows their shape.
 */
export function branch(points: V3[], thick: number, thin = thick, sides = 6): THREE.BufferGeometry {
  const curve = new THREE.CatmullRomCurve3(points.map((p) => new THREE.Vector3(...p)))
  const g = new THREE.TubeGeometry(curve, points.length * 5, thick, sides)
  const { position, uv } = g.attributes
  const copies = curve.getLength() / (Math.PI * (thick + thin))
  const [at, middle] = [new THREE.Vector3(), new THREE.Vector3()]
  for (let i = 0; i < position.count; i++) {
    const along = uv.getX(i)
    curve.getPointAt(along, middle)
    at.fromBufferAttribute(position, i).sub(middle).multiplyScalar(1 + (thin / thick - 1) * along).add(middle)
    position.setXYZ(i, at.x, at.y, at.z)
    uv.setXY(i, uv.getY(i), along * copies)
  }
  return g
}

/** Many parts as one geometry, as stoneSurface's `mergeKinds` makes it, with the surfaces above written in */
export function mergeFine(parts: Part[]): THREE.BufferGeometry {
  const merged = mergeKinds(parts)
  const look = merged.attributes.aLook
  let base = 0
  for (const { shape } of parts) {
    const count = shape.index ? shape.index.count : shape.attributes.position.count
    const { fine: name, grained } = shape.userData as { fine?: Fine; grained?: boolean }
    const uv = shape.attributes.uv
    for (let i = 0; (name || grained) && i < count; i++) {
      const from = shape.index ? shape.index.getX(i) : i
      // A rail keeps what it is made of and only brings its own grain
      look.setXYZ(base + i, uv ? uv.getX(from) : 0, uv ? uv.getY(from) : 0, name ? FINE[name] : look.getZ(base + i))
    }
    base += count
  }
  return merged
}

/**
 * Says where snow lies on something built (`aCoat.y`): on what faces up, `deep` of it, and only above `from` if a
 * height is given (so a thing's feet stay clear).
 */
export function snowOnFlats(g: THREE.BufferGeometry, deep = 1, from = -Infinity): THREE.BufferGeometry {
  const { position, normal, aCoat } = g.attributes
  for (let i = 0; i < position.count; i++) {
    if (position.getY(i) < from) continue
    aCoat.setY(i, Math.max(aCoat.getY(i), deep * THREE.MathUtils.smoothstep(normal.getY(i), 0.35, 0.85)))
  }
  return g
}

const PARS = /* glsl */ `
  uniform sampler2D uFineBark, uFineSign;
  uniform vec4 uFineBoard;
  varying mat3 vFineOwn;
  float fineHash(vec3 p) {
    p = fract(p * 0.3183099 + 0.1) * 17.0;
    return fract(p.x * p.y * p.z * (p.x + p.y + p.z));
  }
  float fineNoise(vec3 p) {
    vec3 i = floor(p), f = fract(p);
    f = f * f * (3.0 - 2.0 * f);
    vec2 e = vec2(0.0, 1.0);
    return mix(
      mix(mix(fineHash(i), fineHash(i + e.yxx), f.x), mix(fineHash(i + e.xyx), fineHash(i + e.yyx), f.x), f.y),
      mix(mix(fineHash(i + e.xxy), fineHash(i + e.yxy), f.x), mix(fineHash(i + e.xyy), fineHash(i + e.yyy), f.x), f.y), f.z);
  }
  float fineCloud(vec3 p) { return fineNoise(p) * 0.55 + fineNoise(p * 2.3 + 7.1) * 0.3 + fineNoise(p * 5.1 + 3.3) * 0.15; }
  /** Which way a surface leans that stands proud by h metres, from how h changes across the screen */
  vec3 fineBump(vec3 at, vec3 n, float h) {
    vec3 sx = dFdx(at), sy = dFdy(at);
    vec3 r1 = cross(sy, n), r2 = cross(n, sx);
    float det = dot(sx, r1);
    return normalize(abs(det) * n - sign(det) * (dFdx(h) * r1 + dFdy(h) * r2));
  }
  /** What a polished thing shows of the night around it: the curtains overhead, the dim snow below */
  vec3 fineSky(vec3 r, vec3 aurora) {
    float band = 0.55 + 0.45 * sin(r.x * 4.0 + r.z * 2.5 + r.y * 3.0);
    vec3 above = mix(vec3(0.012, 0.02, 0.045), aurora * 0.55 * band, smoothstep(0.1, 0.8, r.y));
    return mix(vec3(0.03, 0.04, 0.06) + aurora * 0.03, above, smoothstep(-0.12, 0.08, r.y));
  }
`

/** Brass tarnishes brown in patches and keeps its gold where it is handled; pits go green */
const BRASS = /* glsl */ `
  float tarnish = fineCloud(p * 16.0);
  float pit = smoothstep(0.62, 0.8, fineNoise(p * 70.0) * 0.6 + tarnish * 0.5);
  float dull = smoothstep(0.3, 0.7, tarnish);
  tone = base * mix(1.25, 0.42, dull);
  tone = mix(tone, vec3(0.15, 0.2, 0.16), pit * 0.3);
  high = -pit * 0.0006;
  metal = 0.75;
  rough = mix(0.24, 0.62, max(dull, pit));
  mirror = 1.1 * mix(1.0, 0.35, dull);
  // Gold holds what little light there is
  self = tone * 0.07;
`

/** Paint on steel: it keeps a gloss, chips where it was knocked, and the steel rusts out from every chip */
const ENAMEL = /* glsl */ `
  float knocks = fineCloud(p * 13.0) * 0.8 + fineNoise(p * 60.0) * 0.2;
  float chip = smoothstep(0.64, 0.655, knocks);
  float bleed = smoothstep(0.575, 0.645, knocks) * (1.0 - chip);
  tone = base * (0.86 + 0.28 * fineCloud(p * 5.0));
  tone = mix(tone, tone * vec3(0.62, 0.36, 0.2), bleed * 0.8);
  tone = mix(tone, vec3(0.075, 0.07, 0.068) + vec3(0.09, 0.035, 0.01) * fineNoise(p * 140.0), chip);
  high = -chip * 0.0004;
  metal = chip * 0.6;
  rough = mix(0.3, 0.66, max(chip, bleed));
  mirror = 0.55 * (1.0 - chip) * (0.25 + 0.75 * pow(1.0 - max(dot(outW, -ray), 0.0), 3.0));
`

/** Bare steel: drawn bright along its length where it runs on snow, freckled with rust where it does not */
const STEEL = /* glsl */ `
  float rust = smoothstep(0.55, 0.78, fineCloud(p * 23.0) * 0.75 + fineNoise(p * 110.0) * 0.25);
  tone = mix(base * (0.9 + 0.3 * fineNoise(p * vec3(300.0, 300.0, 9.0))), vec3(0.2, 0.085, 0.035), rust * 0.85);
  high = rust * 0.0005;
  metal = mix(0.8, 0.15, rust);
  rough = mix(0.3, 0.85, rust);
  mirror = 1.2 * (1.0 - rust);
`

/** A lens: nearly black, coated, and whatever is above it rides on it */
const GLASS = /* glsl */ `
  float graze = pow(1.0 - max(dot(outW, -ray), 0.0), 2.5);
  tone = vec3(0.004, 0.008, 0.014);
  rough = 0.06;
  metal = 0.0;
  // The coating throws back violet head on, the sky's own green from the side
  self = fineSky(reflect(ray, outW), uAuroraTint) * (1.4 + 3.0 * graze) + mix(vec3(0.05, 0.02, 0.09), uAuroraTint * 0.35, graze) * (0.6 + 0.4 * sin(length(vLook.xy) * 90.0));
`

/** Wool knitted in rows: every stitch a little V standing proud, a paler stripe every hand's width */
const KNIT = /* glsl */ `
  vec2 stitch = vLook.xy / vec2(0.008, 0.0105);
  vec2 cell = fract(stitch) - 0.5;
  float leg = 1.0 - abs(fract(stitch.x + abs(cell.y) * 0.9) - 0.5) * 2.0;
  float proud = smoothstep(0.1, 0.75, leg) * (0.75 + 0.25 * cos(cell.y * 6.2832));
  float stripe = step(0.62, fract(vLook.x / 0.19));
  float fluff = fineNoise(p * 420.0);
  tone = mix(base, mix(base, vec3(0.82, 0.78, 0.66), 0.82), stripe) * (0.42 + 0.75 * proud) * (0.85 + 0.3 * fluff);
  high = proud * 0.0018;
  rough = 1.0;
  // Fluff catches light from behind
  self = tone * 0.05 * pow(1.0 - max(dot(outW, -ray), 0.0), 2.0);
`

/**
 * Snow rolled into a ball: it was gathered in layers, so there are seams round it; it is lumpy from hands, pocked
 * where bits fell away, and it picked up what lay under the snow as it went.
 */
const PACKED = /* glsl */ `
  vec3 side = scanSides(n);
  vec4 crumbs = scanFrom(uScanSnow, p / 0.42, side, dFdx(p) / 0.42, dFdy(p) / 0.42);
  float lumps = fineCloud(p * 7.0);
  float seam = smoothstep(0.44, 0.5, abs(fract(p.y * 2.6 + fineNoise(p * 3.0) * 1.3) - 0.5)) * smoothstep(0.35, 0.6, fineNoise(p * 2.0 + 5.0));
  float pock = smoothstep(0.72, 0.86, fineNoise(p * 26.0) * 0.7 + crumbs.w * 0.5 + 0.25);
  float grit = step(0.92, fineNoise(p * 130.0)) * smoothstep(0.55, 0.7, fineCloud(p * 5.0 + 9.0));
  high = lumps * 0.011 + crumbs.w * 0.005 - pock * 0.004 - seam * 0.004;
  tone = base * (0.84 + 0.22 * lumps) * (1.0 - 0.16 * pock) * (1.0 - 0.12 * seam) * (1.0 + crumbs.w * 0.25);
  tone = mix(tone, vec3(0.13, 0.11, 0.08), grit * 0.6);
  rough = 0.9 - 0.25 * pock;
  self = tone * uAuroraTint * (0.35 + 0.65 * max(outW.y, 0.0)) * 0.085;
`

/**
 * A signboard. uFineBoard: how long and how tall a board is in metres, how many share the picture, and how much the
 * paint lights itself. The names are cut into grey weathered wood and painted; the paint has gone from the grain's
 * ridges, and the cut still shows where it has.
 */
const SIGN = /* glsl */ `
  vec2 grain = vec2(vLook.y * uFineBoard.z * uFineBoard.y, vLook.x * uFineBoard.x) / 0.55;
  vec4 wood = scanAlong(uScanWood, grain, atW, outW) * vec4(vec3(1.7), 1.5);
  float cut = texture2D(uFineSign, vLook.xy).r;
  float worn = smoothstep(0.1, 0.55, wood.w * 0.6 + fineNoise(p * 9.0) - 0.42);
  float silver = smoothstep(0.25, 0.8, fineCloud(p * 3.0) + wood.w * 0.25);
  tone = mix(base, vec3(0.3, 0.29, 0.27), silver * 0.6) * (1.0 + wood.w * 0.7);
  float paint = smoothstep(0.35, 0.6, cut) * (1.0 - 0.55 * worn);
  tone = mix(tone * (1.0 - 0.45 * smoothstep(0.1, 0.5, cut)), vec3(0.93, 0.87, 0.72), paint);
  lean = wood.xyz;
  high = -smoothstep(0.2, 0.7, cut) * 0.0035;
  rough = 0.86 - wood.w * 0.1;
  // A board gives back a little of the sky whichever way it faces, or half of them could never be read
  self = tone * (0.14 + paint * uFineBoard.w);
`

/** A branch off a birch: its bark in furrows along it, frost on the ridges */
const TWIG = /* glsl */ `
  vec4 bark = scanAlong(uFineBark, vLook.xy, atW, outW) * vec4(vec3(2.6), 2.0);
  tone = base * (1.0 + bark.w * 0.9);
  tone = mix(tone, vec3(0.42, 0.44, 0.46), smoothstep(0.25, 0.9, bark.w) * 0.35 + smoothstep(0.55, 0.95, outW.y) * 0.5);
  lean = bark.xyz;
  rough = 0.92;
`

/** Hemp rope: three strands wound round each other, each of twisted yarn, hairy. Round it `aLook.y` counts turns, not metres. */
const ROPE = /* glsl */ `
  float strand = sin(fract((vLook.x / 0.05 + vLook.y) * 3.0) * 3.1416);
  float yarn = 0.5 + 0.5 * sin(vLook.x / 0.0012 - vLook.y * 44.0);
  tone = base * (0.4 + 0.75 * strand) * (0.8 + 0.3 * yarn) * (0.85 + 0.3 * fineNoise(p * 300.0));
  high = strand * 0.003 + yarn * 0.0004;
  rough = 1.0;
`

/**
 * After stoneLook.ts has laid its own surfaces on. Things that move or turn (`FINE_OWN`) are looked up in their own
 * space, so that nothing slides over them.
 */
const FRAGMENT = /* glsl */ `
  if (vLook.z > ${FINE.brass - 0.5} && vLook.z < ${FINE.rope}.5) {
    float kind = floor(vLook.z + 0.5);
    vec3 atW = cameraPosition + (vec4(-vViewPosition, 0.0) * viewMatrix).xyz;
    vec3 outW = inverseTransformDirection(normal, viewMatrix);
    vec3 ray = normalize(atW - cameraPosition);
    #ifdef FINE_OWN
      vec3 p = vObj;
      vec3 n = normalize(outW * vFineOwn);
    #else
      vec3 p = atW;
      vec3 n = outW;
    #endif
    vec3 base = vColor.rgb, tone = vColor.rgb, lean = vec3(0.0), self = vec3(0.0);
    float high = 0.0, metal = 0.0, rough = 0.5, mirror = 0.0;
    if (kind < ${FINE.brass}.5) { ${BRASS} }
    else if (kind < ${FINE.enamel}.5) { ${ENAMEL} }
    else if (kind < ${FINE.steel}.5) { ${STEEL} }
    else if (kind < ${FINE.glass}.5) { ${GLASS} }
    else if (kind < ${FINE.knit}.5) { ${KNIT} }
    else if (kind < ${FINE.packed}.5) { ${PACKED} }
    else if (kind < ${FINE.sign}.5) { ${SIGN} }
    else if (kind < ${FINE.twig}.5) { ${TWIG} }
    else { ${ROPE} }
    float near = 1.0 / (1.0 + length(vViewPosition) * 0.12);
    // Snow that stoneLook.ts has laid over a part stays on top of all this
    float bare = 1.0 - smoothstep(0.3, 0.6, vCoat.y);
    vec3 bumped = fineBump(atW, normalize(outW + lean * near), high * near);
    vec3 shown = fineSky(reflect(ray, bumped), uAuroraTint);
    // Metal gives the sky back in its own colour more than in the sky's
    shown = mix(vec3(dot(shown, vec3(0.3, 0.55, 0.15))), shown, 0.25);
    normal = normalize(mix(normal, normalize((viewMatrix * vec4(bumped, 0.0)).xyz), bare));
    diffuseColor.rgb = mix(diffuseColor.rgb, tone, bare);
    metalnessFactor = metal * bare;
    roughnessFactor = mix(roughnessFactor, clamp(rough, 0.05, 1.0), bare);
    totalEmissiveRadiance += (self + shown * tone * mirror) * bare;
  }
  #include <lights_physical_fragment>
`

export type FineLook = {
  scans: Scans
  /** The scanned rocks' own pictures (stoneSurface's `rockPictures`), for a thing with such rocks in it; the others need not wait for them */
  rocks?: { color: THREE.Texture; lean: THREE.Texture }
  /** For things that move or turn: lays the small surfaces on in the thing's own space */
  own?: boolean
  /** A signpost's picture of names (white where they are cut), and the boards it is laid on */
  sign?: { names: THREE.Texture; long: number; tall: number; boards: number; glow: number }
  key: string
}

/** No water stands against any of these things */
const DRY = { y: -1e4, reach: 0.1, tint: [0, 0, 0] as [number, number, number], rough: 0.6 }

/** stoneLook.ts's material with the small surfaces above laid on as well. It covers itself, so scans.ts leaves it alone. */
export function fineLook({ scans, rocks = { color: scans.rock, lean: scans.rock }, own = false, sign, key }: FineLook): THREE.MeshStandardMaterial {
  const material = stoneLook({ scans, rocks, line: DRY, key: `fine-${key}` })
  const before = material.onBeforeCompile
  material.onBeforeCompile = (shader, renderer) => {
    before.call(material, shader, renderer)
    Object.assign(shader.uniforms, {
      uFineBark: { value: scans.bark },
      uFineSign: { value: sign?.names ?? null },
      uFineBoard: { value: new THREE.Vector4(sign?.long ?? 1, sign?.tall ?? 1, sign?.boards ?? 1, sign?.glow ?? 0) },
    })
    shader.vertexShader = shader.vertexShader
      .replace('void main() {', 'varying mat3 vFineOwn;\nvoid main() {')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\n  vFineOwn = mat3(normalize(modelMatrix[0].xyz), normalize(modelMatrix[1].xyz), normalize(modelMatrix[2].xyz));')
    shader.fragmentShader = shader.fragmentShader
      .replace('void main() {', `${own ? '#define FINE_OWN\n' : ''}${PARS}\nvoid main() {`)
      .replace('#include <lights_physical_fragment>', FRAGMENT)
  }
  const stone = material.customProgramCacheKey()
  material.customProgramCacheKey = () => `${stone}-${own ? 'own' : 'world'}`
  return material
}

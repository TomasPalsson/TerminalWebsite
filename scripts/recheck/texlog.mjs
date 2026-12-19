// what is on the graphics card as textures: every live WebGL texture (created and not deleted), named by the three.js texture
// that owns it when one in the scene does; for leak.mjs with TEXLOG=1
export const watchTextures = (p) => p.addInitScript(() => {
  const live = new Map(); let n = 0
  for (const C of [window.WebGLRenderingContext, window.WebGL2RenderingContext]) {
    if (!C) continue
    const make = C.prototype.createTexture, drop = C.prototype.deleteTexture, bind = C.prototype.bindTexture, active = C.prototype.activeTexture
    const tex2d = C.prototype.texImage2D, store = C.prototype.texStorage2D
    C.prototype.activeTexture = function (u) { this.__unit = u; return active.call(this, u) }
    C.prototype.bindTexture = function (t, x) { (this.__bound ??= {})[`${this.__unit}:${t}`] = x; return bind.call(this, t, x) }
    C.prototype.createTexture = function () { const x = make.call(this); live.set(x, { id: ++n, size: '?', made: (new Error().stack || '').split('\n').slice(2, 7).map(s => s.trim().replace(/https?:\/\/[^/]+/, '')).join(' < ') }); return x }
    C.prototype.deleteTexture = function (x) { live.delete(x); return drop.call(this, x) }
    const sized = (gl, t, w, h) => { const x = gl.__bound?.[`${gl.__unit}:${t}`]; const e = x && live.get(x); if (e && e.size === '?') e.size = `${w}x${h}` }
    C.prototype.texImage2D = function (...a) { if (a.length >= 8) sized(this, a[0], a[3], a[4]); else if (a[5]) sized(this, a[0], a[5].width ?? a[5].videoWidth, a[5].height ?? a[5].videoHeight); return tex2d.apply(this, a) }
    C.prototype.texStorage2D = function (t, l, f, w, h) { sized(this, t, w, h); return store.call(this, t, l, f, w, h) }
  }
  window.__liveTextures = live
})

// a snapshot: { count, items: [{ key, what }] }, key the GL texture's id, what a name for it
export const textureSnapshot = (p) => p.evaluate(() => {
  const { gl, scene } = __r3f.getState(), owner = new Map()
  const name = (t, where) => `${t.name || t.constructor?.name || 'Texture'} ${t.image?.width ?? t.source?.data?.width ?? '?'}x${t.image?.height ?? t.source?.data?.height ?? '?'} ${t.image?.currentSrc?.split('/').pop() || t.image?.src?.split('/').pop() || ''} on ${where}`
  const own = (t, where) => { if (!t?.isTexture) return; const h = gl.properties.get(t).__webglTexture; if (h && !owner.has(h)) owner.set(h, name(t, where)) }
  const look = (m, where) => { for (const k in m) { const v = m[k]; if (v?.isTexture) own(v, `${where}.${k}`) } for (const k in m.uniforms ?? {}) own(m.uniforms[k]?.value, `${where}.u.${k}`) }
  own(scene.background, 'background'); own(scene.environment, 'environment')
  scene.traverse(o => { const ms = Array.isArray(o.material) ? o.material : o.material ? [o.material] : []; ms.forEach(m => look(m, `${o.name || o.type}/${m.name || m.type}`)); if (o.shadow?.map) own(o.shadow.map.texture, `${o.name || o.type}.shadow`) })
  return { count: gl.info.memory.textures, items: [...window.__liveTextures].map(([h, e]) => ({ key: e.id, what: owner.get(h) ?? `(not in scene) ${e.size} made at ${e.made}` })) }
})

// what came and what went between two snapshots, by name: a texture made again for this trip in place of last trip's
// (same name, a new one on the card, the old one deleted) cancels out, so what is left is what stayed on the card
export const textureDiff = (a, b) => {
  const short = (i) => i.what.replace(/ made at .*/, ''), count = (list) => list.reduce((m, i) => m.set(short(i), (m.get(short(i)) ?? 0) + 1), new Map())
  const [had, has] = [count(a.items), count(b.items)], names = new Set([...had.keys(), ...has.keys()])
  const net = [...names].map((n) => [n, (has.get(n) ?? 0) - (had.get(n) ?? 0)]).filter(([, d]) => d)
  return { added: net.filter(([, d]) => d > 0).map(([n, d]) => `${d}x ${n}`), removed: net.filter(([, d]) => d < 0).map(([n, d]) => `${-d}x ${n}`) }
}

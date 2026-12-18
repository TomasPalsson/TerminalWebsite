import { chromium, devices } from 'playwright-core'
export { devices }
export const DIR = import.meta.dirname
const t0 = Date.now(), say = console.log
console.log = (...a) => say(`${Math.round((Date.now() - t0) / 1000)}s`, ...a)
export async function open(opts = { viewport: { width: 1280, height: 760 } }) {
  const b = await chromium.launch({ executablePath: process.env.CHROME || '/opt/pw-browsers/chromium-1243/chrome-linux64/chrome', args: ['--headless=new', '--ignore-gpu-blocklist', '--autoplay-policy=no-user-gesture-required', '--use-angle=vulkan', '--enable-features=Vulkan', '--disable-vulkan-surface'] })
  const c = await b.newContext(opts), p = await c.newPage(), errs = []
  p.on('pageerror', e => { errs.push('PAGE ' + e.message.slice(0, 500)); console.log('PAGEERROR', e.message.slice(0, 500)) })
  p.on('console', m => { if (m.type() === 'error') { errs.push(m.text().slice(0, 500)); console.log('CONSOLE', m.text().slice(0, 300)) } })
  await p.addInitScript(() => { window.__REACT_DEVTOOLS_GLOBAL_HOOK__ = { renderers: new Map(), supportsFiber: true, inject: () => 1, onScheduleFiberRoot() {}, onCommitFiberUnmount() {}, onPostCommitFiberRoot() {}, onCommitFiberRoot(_, r) { const c = r.containerInfo; if (c?.getState?.().camera) window.__r3f = c } } })
  return { b, c, p, errs }
}
export const tools = (p) => {
  const at = () => p.evaluate(() => { const c = __r3f.getState().camera; return [c.position.x, c.position.y, c.position.z].map(v => +v.toFixed(2)) })
  const go = (x, z, tx, tz, ty = 0) => p.evaluate(([x, z, tx, tz, ty]) => { const c = __r3f.getState().camera; c.position.x = x; c.position.z = z; c.rotation.set(ty, Math.atan2(-(tx - x), -(tz - z)), 0, 'YXZ') }, [x, z, tx, tz, ty])
  const label = () => p.locator('text=[E]').first().locator('..').textContent({ timeout: 1500 }).catch(() => 'nothing')
  const state = () => p.evaluate(() => { const { gl, scene, camera } = __r3f.getState(); const f = scene.fog; let n = 0; scene.traverse(() => n++); return { geo: gl.info.memory.geometries, tex: gl.info.memory.textures, programs: gl.info.programs.length, objects: n, env: scene.environmentIntensity, fog: f ? [f.color.getHexString(), f.near, f.far] : null, far: camera.far, calls: gl.info.render.calls, tris: gl.info.render.triangles } })
  const outside = () => p.evaluate(() => /\d+\/12 lights|every light is home/.test(document.body.innerText))
  const lights = () => p.evaluate(() => document.body.innerText.match(/\d+\/12 lights|every light is home/)?.[0] ?? null)
  const fps = () => p.locator('text=/\\d+ fps/').first().textContent({ timeout: 1500 }).catch(() => '?')
  const snap = n => p.screenshot({ path: `${DIR}/shots/${n}.png` }).catch(e => console.log('snap failed', e.message.slice(0, 80)))
  const until = (fn, arg, ms = 120000) => p.waitForFunction(fn, arg, { timeout: ms, polling: 500 }).then(() => true).catch(() => false)
  const goOut = () => until(() => /\d+\/12 lights|every light is home/.test(document.body.innerText) && !document.querySelector('[data-travelling]'))
  const goneIn = () => until(() => !/\d+\/12 lights|every light is home/.test(document.body.innerText))
  return { at, go, label, state, outside, lights, fps, snap, until, goOut, goneIn }
}

// HUNT=2 for outside.mjs: a second hunt. Brings the first light home, starts the hunt over from the map (a new seed), writes SEED= into the hunt record if
// given, reloads and goes out again (the layout must survive the reload), tolls the bell and matches the pillars to the layout,
// then wins every light where the page says it waits (window.__hunt, read only): plain ones walked up to from 2.7 to 4.2 m with W,
// the ice jumped on, the tree's knocked down, the star called down, the geyser's waited for, the sledge's ridden; the closing card last
const ORDER = { walk: 0, ice: 1, snowball: 2, stars: 3, geyser: 4, sledge: 5 }

export async function secondHunt({ p, go, at, label, line, pill, count, caught, snap, goOut, errs }) {
  // The map offers to start over once a light is home: the first, by the snowmen
  await go(6.9, 10.5, 6.1, 9.7, .1); console.log('first light by the snowmen:', (await caught(0)) ? 'home' : 'NOT caught')
  await p.keyboard.press('m'); await p.waitForFunction(() => /start the hunt over/.test(document.body.innerText), null, { timeout: 20000 }).catch(() => {})
  // R twice: the map's start over asks first
  await p.keyboard.press('r'); await p.waitForFunction(() => /scatter them all again/.test(document.body.innerText), null, { timeout: 20000 }).catch(() => {}); await p.keyboard.press('r')
  await p.waitForFunction(() => window.__hunt?.hunt().hunt > 1, null, { timeout: 30000 }).catch(() => {})
  // What the terminal says waits for the map to close
  await p.keyboard.press('m'); await p.waitForFunction(() => /somewhere new/.test(document.body.innerText), null, { timeout: 10000 }).catch(() => {}); console.log('started over:', await line(), '|', await pill())
  const dealt = await p.evaluate(() => ({ ...window.__hunt.hunt(), lights: window.__hunt.lights(), first: window.__hunt.layoutOf(null) }))
  console.log('hunt', dealt.hunt, 'seed', dealt.seed, '| moved from the first hunt’s spots:', dealt.lights.filter((l, i) => Math.hypot(l.x - dealt.first[i].x, l.z - dealt.first[i].z) > 1).length, 'of 12')
  const seed = process.env.SEED ? +process.env.SEED : dealt.seed
  // Written as the reloaded page starts, before it reads the record: written now, the hunt's clock could save its own seed over it first
  if (process.env.SEED) await p.addInitScript((seed) => { const r = JSON.parse(localStorage.getItem('terminal3d-hunt')); localStorage.setItem('terminal3d-hunt', JSON.stringify({ ...r, seed })) }, seed)
  const expected = process.env.SEED ? await p.evaluate((s) => window.__hunt.layoutOf(s), seed) : dealt.lights
  await p.reload(); await p.waitForTimeout(13000); await goOut()
  const lights = await p.evaluate(() => window.__hunt.lights())
  console.log('after the reload: hunt', JSON.stringify(await p.evaluate(() => window.__hunt.hunt())), '| layout as kept:', JSON.stringify(lights) === JSON.stringify(expected), '|', await pill())
  lights.forEach((l) => console.log(`  ${l.id} ${l.challenge} at ${l.x.toFixed(1)},${l.y.toFixed(1)},${l.z.toFixed(1)}: ${l.hint}`))
  await bell(p, go, label, lights)
  for (const l of [...lights].sort((a, b) => ORDER[a.challenge] - ORDER[b.challenge])) await win(l, { p, go, at, label, line, pill, count, caught, snap })
  await p.waitForTimeout(2500); await snap('h2-ending'); await p.waitForFunction(() => /found in/.test(document.body.innerText), null, { timeout: 30000 }).catch(() => {})
  console.log('ending:', await p.evaluate(() => [...document.querySelectorAll('div')].filter(d => /found in/.test(d.innerText)).sort((a, b) => a.innerText.length - b.innerText.length)[0]?.innerText.replace(/\n+/g, ' | ') ?? 'no closing card'))
  console.log('score line on the card takes', await p.evaluate(() => { const e = [...document.querySelectorAll('p')].find(e => /found in/.test(e.innerText)); return e ? Math.round(e.getBoundingClientRect().height / parseFloat(getComputedStyle(e).lineHeight)) : 0 }), 'line(s)')
  console.log('found:', await pill(), '| record:', await p.evaluate(() => localStorage.getItem('terminal3d-hunt')), '|', [...errs].join('\n') || 'no errors')
}

/** The church bell from the snow in its gateway; then every pillar standing is matched to a light of the layout */
async function bell(p, go, label, lights) {
  await go(-14.96, 0.92, -16.54, 0.72, .05); for (let i = 0; i < 30 && !/bell/i.test(await label()); i++) await p.waitForTimeout(1000)
  const standing = () => p.evaluate(() => { const out = []; __r3f.getState().scene.traverse(o => { if (o.isMesh && o.geometry.parameters?.height === 2.4 && o.visible && o.scale.y > 4) out.push([o.position.x, o.position.z]) }); return out })
  let tall = []
  for (let i = 0; i < 3 && !tall.length; i++) { await go(-14.96, 0.92, -16.54, 0.72, .05); await p.waitForTimeout(1000); await p.keyboard.press('e'); await go(-12, 4, -40, 30, .15); await p.waitForTimeout(1500); tall = await standing() }
  const matched = lights.filter((l) => tall.some(([x, z]) => Math.hypot(x - l.x, z - l.z) < 1.5))
  console.log('bell: pillars standing', tall.length, '| over this layout’s lights:', matched.length, 'of', lights.length, lights.filter((l) => !matched.includes(l)).map((l) => l.id).join() || '')
}

const aim = (p, x, y, z, low = 0) => p.evaluate(([x, y, z, low]) => { const c = __r3f.getState().camera; const d = Math.hypot(x - c.position.x, z - c.position.z); c.rotation.set(Math.atan2(y - c.position.y, d) - low, Math.atan2(-(x - c.position.x), -(z - c.position.z)), 0, 'YXZ') }, [x, y, z, low])

/** A plain light: from the first of 24 starts 2.7 to 4.2 m off (then the same again, a step higher) where the walker is not pushed out of something, walk up to it with W */
async function walkUp(l, { p, go, at, pill, caught, count }) {
  const had = await count()
  for (let k = 0; k < 48; k++) {
    const a = k * Math.PI / 4 + Math.atan2(-l.z, -l.x), r = [3.4, 2.7, 4.2][Math.floor(k / 8) % 3], sx = l.x + Math.cos(a) * r, sz = l.z + Math.sin(a) * r
    await go(sx, sz, l.x, l.z, 0); await p.waitForTimeout(1500)
    const [x, y, z] = await at()
    // Not pushed out of anything, and first standing where the light is within reach of the eyes (not on the boards over
    // the one under the pier); failing that, above it, to step down to it (from the pier into the boat)
    if (Math.hypot(x - sx, z - sz) > 0.3 || Math.abs(y - l.y) > 1.9 + (k >= 24 ? 1.6 : 0) || y - l.y < -1.9) continue
    const near = await pill()
    // W until a metre off (no further, or the boards over the one under the pier are stepped onto), then wait for it
    await p.keyboard.down('w')
    let ok = false
    for (let i = 0; i < 40 && !ok; i++) {
      await aim(p, l.x, l.y, l.z); ok = await caught(had, 900)
      const [hx, , hz] = await at()
      if (Math.hypot(hx - l.x, hz - l.z) < 1.0) { await p.keyboard.up('w'); ok = ok || await caught(had, 4000); break }
    }
    await p.keyboard.up('w')
    console.log(`  ${l.id}: from ${x.toFixed(1)},${z.toFixed(1)} (${near})`, ok ? 'walked up to it' : `NOT caught walking, stopped at ${await at()}`)
    if (ok) return true
  }
  console.log(`  ${l.id}: no free start 2.7 to 4.2 m off; teleported to 0.8 m`); await go(l.x + 0.8, l.z, l.x, l.z); return caught(had)
}

/** Each light in the way it is won */
async function win(l, h) {
  const { p, go, label, line, count, caught, snap } = h
  const had = await count()
  if (l.challenge === 'walk') await walkUp(l, h)
  if (l.challenge === 'ice') {
    await go(l.x + 0.6, l.z + 0.3, l.x, l.z, -.5); await p.waitForTimeout(1500); console.log('  lake:', await line())
    for (let i = 0; i < 6 && !(await caught(had, 300)); i++) { await p.keyboard.press('Space'); await p.waitForTimeout(400); await p.keyboard.press('Space'); await p.waitForTimeout(4000) }
  }
  if (l.challenge === 'snowball') {
    for (const [dx, dz] of [[5, 3], [-5, 3], [5, -3], [-5, -3], [0, 5.5], [0, -5.5]]) {
      if (await count() > had) break
      await go(l.x + dx, l.z + dz, l.x, l.z, .45); await p.waitForTimeout(1500)
      for (let i = 0; i < 4 && await count() === had; i++) { await aim(p, l.x, l.y, l.z, .03 * (i % 3)); await p.keyboard.press('f'); await p.waitForTimeout(2500) }
    }
  }
  if (l.challenge === 'stars') { await go(-27.3, 25.6, -29, 25, -.25); for (let i = 0; i < 10 && !/Telescope/.test(await label()); i++) await p.waitForTimeout(1000); await p.keyboard.press('e'); await caught(had, 60000) }
  if (l.challenge === 'geyser') { await go(62, 16, l.x, l.z, .12); await p.waitForTimeout(1500); console.log('  geyser:', await line()); await caught(had, +(process.env.GEYSER || 150000)) }
  if (l.challenge === 'sledge') { await go(-58.5, 52.5, -60, 51, -.6); await p.waitForTimeout(900); console.log('  sledge:', await label(), '|', await line()); await p.keyboard.press('e'); await caught(had, +(process.env.RIDE || 240000)) }
  const won = (await count()) > had
  if (l.challenge !== 'walk' || !won) await snap(`h2-${l.id}`)
  console.log(`${l.id} (${l.challenge}):`, won ? 'caught' : 'NOT caught', '|', await h.pill())
}

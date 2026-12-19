// HUNT=2 for phoneworld.mjs: a second hunt on a phone, with the thumbs where they can. Brings the first light home with the stick, starts the hunt over
// from the map's notes tab (taps), writes SEED= into the hunt record if given, reloads, taps Outside again and checks the layout survived, tolls the bell
// with the use button and matches the pillars to the layout, then wins every light where the page says it waits (window.__hunt, read only). Getting
// to each light is a TELEPORT (said every time); the stick walks up to the plain ones (the script keeps the view turned onto the light while it is
// held, as a thumb on the look side would), Jump cracks the ice, the snowball button knocks the tree's down, the use button turns the telescope and
// starts the sledge, standing still waits out the geyser. The closing card last.
const ORDER = { walk: 0, ice: 1, snowball: 2, stars: 3, geyser: 4, sledge: 5 }

const turnTo = (p, x, y, z, low = 0) => p.evaluate(([x, y, z, low]) => { const c = __r3f.getState().camera; const d = Math.hypot(x - c.position.x, z - c.position.z); c.rotation.set(Math.atan2(y - c.position.y, d) - low, Math.atan2(-(x - c.position.x), -(z - c.position.z)), 0, 'YXZ') }, [x, y, z, low])
const eye = (p) => p.evaluate(() => { const c = __r3f.getState().camera.position; return [c.x, c.y, c.z] })

export async function phoneSecondHunt(h) {
  const { p, found, line } = h
  await h.walkFirst()
  await startOver(h)
  const lights = await reloadKept(h)
  await bell(h, lights)
  for (const l of [...lights].sort((a, b) => ORDER[a.challenge] - ORDER[b.challenge])) await win(l, h)
  console.log('second hunt: found', await found(), '|', await line())
  return p
}

/** The map's notes tab has "start the hunt over", asked twice; the map is closed again after */
async function startOver({ p }) {
  await p.getByRole('button', { name: /^Map/ }).tap(); await p.waitForFunction(() => /notes/.test(document.body.innerText), null, { timeout: 20000 }).catch(() => {})
  if (await p.getByRole('tab').count()) await p.getByRole('tab', { name: /notes/ }).tap()
  await p.getByRole('button', { name: /start the hunt over/ }).tap(); await p.getByRole('button', { name: /scatter them all again/ }).tap()
  await p.waitForFunction(() => window.__hunt?.hunt().hunt > 1, null, { timeout: 30000 }).catch(() => {})
  await p.getByRole('button', { name: /^Map/ }).tap()
  const dealt = await p.evaluate(() => ({ ...window.__hunt.hunt(), lights: window.__hunt.lights(), first: window.__hunt.layoutOf(null) }))
  console.log('started over from the map (taps): hunt', dealt.hunt, 'seed', dealt.seed, '| moved from the first hunt’s spots:', dealt.lights.filter((l, i) => Math.hypot(l.x - dealt.first[i].x, l.z - dealt.first[i].z) > 1).length, 'of 12')
}

/** SEED= written as the reloaded page starts (before it reads the record), then out of the door again with a tap: the layout must be the one dealt */
async function reloadKept(h) {
  const { p } = h
  const seed = process.env.SEED ? +process.env.SEED : (await p.evaluate(() => window.__hunt.hunt())).seed
  if (process.env.SEED) await p.addInitScript((seed) => { const r = JSON.parse(localStorage.getItem('terminal3d-hunt')); localStorage.setItem('terminal3d-hunt', JSON.stringify({ ...r, seed })) }, seed)
  const expected = await p.evaluate((s) => window.__hunt.layoutOf(s), seed)
  await p.reload(); await p.waitForTimeout(14000)
  await p.getByRole('button', { name: 'Outside' }).tap(); await p.waitForFunction(() => window.__hunt && /lights/.test(document.body.innerText), null, { timeout: 180000 }); await p.waitForTimeout(3000)
  await h.measure()
  const lights = await p.evaluate(() => window.__hunt.lights())
  console.log('after the reload: hunt', JSON.stringify(await p.evaluate(() => window.__hunt.hunt())), '| layout as kept:', JSON.stringify(lights) === JSON.stringify(expected))
  lights.forEach((l) => console.log(`  ${l.id} ${l.challenge} at ${l.x.toFixed(1)},${l.y.toFixed(1)},${l.z.toFixed(1)}: ${l.hint}`))
  return lights
}

/** The church bell from its gateway (TELEPORT), tolled with the use button; every pillar standing is matched to a light of the layout */
async function bell({ p, go, tapUse }, lights) {
  await go(-14.96, 0.92, -16.54, 0.72, .05)
  const tolled = await tapUse(/bell/i)
  await go(-12, 4, -40, 30, .15); await p.waitForTimeout(1500)
  const tall = await p.evaluate(() => { const out = []; __r3f.getState().scene.traverse(o => { if (o.isMesh && o.geometry.parameters?.height === 2.4 && o.visible && o.scale.y > 4) out.push([o.position.x, o.position.z]) }); return out })
  const matched = lights.filter((l) => tall.some(([x, z]) => Math.hypot(x - l.x, z - l.z) < 1.5))
  console.log('bell:', tolled ? 'tolled by the use button' : 'NO use button', '| pillars standing', tall.length, '| over this layout’s lights:', matched.length, 'of', lights.length)
}

/** Holds the stick forward for up to 15 s, the view kept on the light; true once it is home */
async function holdStick({ p, cdp, stick, found }, l, had) {
  const [sx, sy] = stick()
  const t = (type, x, y) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x, y, id: 1 }] })
  await t('touchStart', sx, sy); for (let k = 1; k <= 8; k++) { await t('touchMove', sx, sy - 60 * k / 8); await p.waitForTimeout(16) }
  let ok = false
  for (let s = 0; s < 15 && !ok; s++) { await turnTo(p, l.x, l.y, l.z); await p.waitForTimeout(1000); ok = (await found()) > had }
  await t('touchEnd')
  return ok
}

/** A plain light: put 2.7 to 4.2 m off where the walker is not pushed out of anything and the light is within reach of the eyes (TELEPORT), then the stick */
async function walkUp(l, h) {
  const { p, go, found, caught } = h
  const had = await found()
  for (let k = 0; k < 48; k++) {
    const a = k * Math.PI / 4 + Math.atan2(-l.z, -l.x), r = [3.6, 2.7, 4.2][Math.floor(k / 8) % 3], sx = l.x + Math.cos(a) * r, sz = l.z + Math.sin(a) * r
    await go(sx, sz, l.x, l.z, 0); await p.waitForTimeout(1500)
    const [x, y, z] = await eye(p)
    if (Math.hypot(x - sx, z - sz) > 0.3 || Math.abs(y - l.y) > 1.9 + (k >= 24 ? 1.6 : 0) || y - l.y < -1.9) continue
    const ok = await holdStick(h, l, had)
    console.log(`  ${l.id}: TELEPORT ${r} m off, then`, ok ? 'walked up with the stick' : `the stick did NOT get there (stopped at ${(await eye(p)).map((v) => v.toFixed(1))})`)
    if (ok) return
  }
  console.log(`  ${l.id}: no free start, or the stick never got there: TELEPORT to 0.8 m`); await go(l.x + 0.8, l.z, l.x, l.z); await caught(had)
}

/** Each light in the way it is won */
async function win(l, h) {
  const { p, go, found, caught, line, tapUse, snap } = h
  const had = await found()
  if (l.challenge === 'walk') await walkUp(l, h)
  if (l.challenge === 'ice') {
    await go(l.x + 0.6, l.z + 0.3, l.x, l.z, -.5); await p.waitForTimeout(1500); console.log('  lake (TELEPORT over it):', await line())
    for (let i = 0; i < 8 && !(await caught(had, 300)); i++) { await p.getByLabel('Jump').tap(); await p.waitForTimeout(3500) }
  }
  if (l.challenge === 'snowball') {
    for (const [dx, dz] of [[5, 3], [-5, 3], [5, -3], [-5, -3], [0, 5.5], [0, -5.5]]) {
      if (await found() > had) break
      await go(l.x + dx, l.z + dz, l.x, l.z, .45); await p.waitForTimeout(1500); await turnTo(p, l.x, l.y, l.z)
      for (let i = 0; i < 4 && await found() === had; i++) { await p.getByLabel('Throw a snowball').tap(); await caught(had, 3000) }
    }
  }
  if (l.challenge === 'stars') { await go(-27.3, 25.6, -29, 25, -.25); console.log('  telescope (TELEPORT):', (await tapUse(/telescope/i)) ? 'turned by the use button' : 'NO use button'); await caught(had, 60000) }
  if (l.challenge === 'geyser') { await go(62, 16, l.x, l.z, .12); await p.waitForTimeout(1500); console.log('  geyser (TELEPORT, then standing still):', await line()); await caught(had, +(process.env.GEYSER || 180000)) }
  if (l.challenge === 'sledge') { await go(-58.5, 52.5, -60, 51, -.6); console.log('  sledge (TELEPORT onto it):', (await tapUse(/sledge/i)) ? 'started by the use button' : 'NO use button'); await caught(had, +(process.env.RIDE || 300000)) }
  const won = (await found()) > had
  if (l.challenge !== 'walk' || !won) await snap(`h2-${l.id}`)
  console.log(`${l.id} (${l.challenge}):`, won ? 'caught' : 'NOT caught', '| found', await found())
}

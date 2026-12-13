import { launch } from './browser.mjs'
import assert from 'node:assert/strict'
import { writeFileSync, mkdirSync } from 'node:fs'
const folder = 'artifacts/mobile/layout/'
mkdirSync(folder, { recursive: true })
const b = await launch()
const p = await b.newPage({
  isMobile: true,
  hasTouch: true,
  deviceScaleFactor: 2,
  viewport: { width: 568, height: 320 },
})
const cdp = await p.context().newCDPSession(p)
const log = { chrome: b.version(), errors: [], samples: [] }
p.setDefaultTimeout(6000)
p.on('pageerror', (e) => log.errors.push(e.message))
const tap = (k) =>
  p
    .locator('[data-a="' + k + '"]:visible')
    .last()
    .tap()
const send = (type, ...touchPoints) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints })
async function start(selector, id, x = 0, y = 0) {
  const box = await p.locator(selector).boundingBox()
  const a = { id, x: box.x + box.width / 2, y: box.y + box.height / 2 }
  await send('touchStart', a)
  if (x || y) await send('touchMove', { ...a, x: a.x + x, y: a.y + y })
}
async function sample(stage) {
  await p.waitForTimeout(160)
  const data = await p.evaluate(() => {
    const s = readGame()
    return {
      time: s.time,
      x: s.player.x,
      moving: s.player.moving,
      preview: s.preview,
      cd: s.player.cd,
      active: document.querySelectorAll('.held').length,
      viewport: [innerWidth, innerHeight],
      zoom: visualViewport.scale,
      scroll: [scrollX, scrollY],
      audio: s.audio.state,
    }
  })
  log.samples.push({ stage, ...data })
  return data
}
try {
  await p.addInitScript(() => {
    localStorage.setItem('gods-prefs', '{"quality":null,"control":false,"stick":"bad","size":0,"music":1000}')
    Element.prototype.requestFullscreen = () => Promise.reject(new Error('rejected for test'))
  })
  await p.goto('http://127.0.0.1:5173/')
  await tap('full')
  await tap('select')
  await tap('pick1')
  await tap('start')
  await p.waitForSelector('#stick')
  log.prefs = await p.evaluate(() => JSON.parse(localStorage.getItem('gods-prefs')))
  assert.equal(log.prefs.size, 100)
  assert.equal(log.prefs.quality, 1)
  await p.addStyleTag({ content: ':root{--left:48px;--right:48px;--bottom:21px;--top:12px}' })
  await start('#stick', 1, 43)
  await start('[data-skill="1"]', 2, 40, -15)
  await start('#attack', 3)
  const active = await sample('moving, aiming, holding attack')
  assert.equal(active.active, 3)
  assert.ok(active.moving && active.preview === 1)
  log.clearance = await p.evaluate(() => {
    const box = (sel) => document.querySelector(sel).getBoundingClientRect()
    return {
      recall: box('[data-a=recall]').left - box('#stickZone').right,
      hp: box('[data-skill="0"]').left - box('.hero').right,
    }
  })
  await p.screenshot({
    path: folder + (process.argv[2] === 'before' ? 'before-' : '') + 'narrow-insets.jpg',
    quality: 92,
    scale: 'css',
  })
  await p.setViewportSize({ width: 320, height: 568 })
  await p.waitForSelector('.turn')
  const paused = await sample('rotate')
  await send('touchEnd')
  await tap('full')
  assert.equal((await sample('rejected fullscreen')).time, paused.time)
  await p.setViewportSize({ width: 568, height: 320 })
  await p.waitForSelector('.turn', { state: 'detached' })
  const back = await sample('landscape again')
  assert.ok(!back.active && !back.moving && back.preview === -1 && !back.cd[1] && back.time > paused.time)
  await start('#stick', 4, 42)
  await start('[data-skill="0"]', 5, -45, 15)
  await p.setViewportSize({ width: 568, height: 280 })
  const resized = await sample('reduced height')
  assert.equal(resized.active, 0)
  await send('touchEnd')
  await start('#stick', 6, 42)
  await start('#attack', 7)
  await start('[data-skill="2"]', 8, 33, 12)
  await sample('before blur')
  await p.evaluate(() => window.dispatchEvent(new Event('blur')))
  await send('touchEnd')
  await p.waitForSelector('.dialog.settings')
  const away = await sample('blur')
  await p.evaluate(() => window.dispatchEvent(new Event('focus')))
  await tap('close')
  const resumed = await sample('continue')
  assert.ok(!resumed.active && !resumed.moving && resumed.preview === -1 && resumed.cd.every((v) => v === 0))
  assert.equal(away.audio, 'suspended')
  assert.equal(resumed.audio, 'running')
  assert.equal(resumed.x, away.x)
  assert.ok(resumed.time - away.time < 0.5)
  assert.ok(log.samples.every((d) => d.zoom === 1 && d.scroll.every((n) => n === 0)))
  assert.deepEqual(log.errors, [])
  if (process.argv[2] !== 'before') {
    assert.ok(log.clearance.recall >= 0 && log.clearance.hp >= 0)
    log.passed = true
  }
} finally {
  console.log(log.clearance, log.errors, log.passed)
  writeFileSync(
    folder + (process.argv[2] === 'before' ? 'before-' : '') + 'interrupt.json',
    JSON.stringify(log, null, 2),
  )
  await b.close()
}

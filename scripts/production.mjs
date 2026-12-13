import { mkdirSync } from 'node:fs'
mkdirSync('artifacts/mobile/deploy', { recursive: true })
import { launch } from './browser.mjs'
import { readdirSync, readFileSync, writeFileSync } from 'node:fs'
import { cpus, release, arch } from 'node:os'
import assert from 'node:assert/strict'
const url = 'http://127.0.0.1:' + (process.env.ARENA_PORT || 8088) + '/'
const b = await launch(),
  ctx = await b.newContext({ viewport: { width: 1440, height: 900 } }),
  p = await ctx.newPage()
const data = {
  url,
  chrome: b.version(),
  cpu: cpus()[0].model,
  os: release() + ' ' + arch(),
  quality: '标准',
  assets: [],
  errors: [],
}
p.on('pageerror', (e) => data.errors.push(e.message))
p.on('response', (r) => {
  if (r.status() >= 400) data.errors.push(r.url())
})
const click = (a) =>
  p
    .locator('[data-a="' + a + '"]')
    .last()
    .click()
const key = (k) => p.keyboard.press(k)
const wait = (t) => p.waitForTimeout(t)
const shot = (n) =>
  p.screenshot({ path: 'artifacts/mobile/deploy/' + n + '.jpg', quality: 92, animations: 'disabled' })
try {
  for (const folder of ['art', 'sounds']) {
    for (const file of readdirSync('public/' + folder)) {
      const name = folder + '/' + file
      const r = await fetch(url + name)
      assert.ok(r.ok && readFileSync('public/' + name).equals(Buffer.from(await r.arrayBuffer())), name)
      data.assets.push(name)
    }
  }
  await p.goto(url + '?pilot&slice')
  await p.waitForSelector('.home')
  await click('full')
  await p.waitForFunction(() => document.fullscreenElement !== null)
  await click('full')
  await click('select')
  await click('pick2')
  await click('start')
  await p.waitForSelector('#field')
  data.gpu = await p.evaluate(() => {
    const gl = document.createElement('canvas').getContext('webgl')
    return gl?.getExtension('WEBGL_debug_renderer_info') ? gl.getParameter(37446) : 'unknown'
  })
  data.debug = await p.evaluate(() => typeof window.readGame)
  assert.equal(data.debug, 'undefined')
  await click('shop')
  await click('buy3')
  await click('close')
  await p.mouse.move(975, 455)
  await p.keyboard.down('d')
  await p.mouse.down()
  await wait(6850)
  await p.keyboard.up('d')
  await p.evaluate(() => {
    const start = performance.now()
    window.intervals = []
    let last = start
    function frame() {
      const t = performance.now()
      window.intervals.push(t - last)
      last = t
      if (t - start < 6000) requestAnimationFrame(frame)
    }
    requestAnimationFrame(frame)
  })
  await wait(760)
  await key('q')
  await wait(580)
  await key('r')
  await wait(1200)
  await p.mouse.move(960, 452)
  await key('e')
  await p.mouse.move(965, 459)
  await wait(1900)
  await key('q')
  await wait(1750)
  const intervals = await p.evaluate(() => window.intervals)
  const seconds = intervals.reduce((a, b) => a + b, 0) / 1000
  data.sample = {
    resolution: [1440, 900],
    seconds,
    frames: intervals.length,
    fps: intervals.length / seconds,
    p95ms: intervals.sort((a, b) => a - b)[Math.floor(intervals.length * 0.95)],
  }
  await shot('production')
  await p.mouse.up()
  // Playwright 默认保持目标页聚焦。还原 Chrome 原生焦点派发再切页。
  const session = await ctx.newCDPSession(p)
  await session.send('Emulation.setFocusEmulationEnabled', { enabled: false })
  await p.bringToFront()
  await wait(160)
  data.focusBefore = await p.evaluate(() => [document.hasFocus(), document.visibilityState])
  if (await p.locator('.dialog.settings').isVisible()) await key('Escape')
  await p.keyboard.down('w')
  const extra = await p.context().newPage()
  await extra.bringToFront()
  await wait(320)
  data.focusAway = await p.evaluate(() => [document.hasFocus(), document.visibilityState])
  await p.bringToFront()
  await p.keyboard.up('w')
  data.autoPause = await p.locator('.dialog.settings').isVisible()
  assert.ok(data.autoPause, '切换标签页应暂停')
  if (data.autoPause) await key('Escape')
  await extra.close()
  await click('stats')
  await wait(420)
  await shot('live-score')
  await click('close')
  await key('b')
  await wait(1200)
  await p.keyboard.down('a')
  await wait(550)
  await p.keyboard.up('a')
  await click('settings')
  await p.locator('#quality').selectOption('0.68')
  await click('close')
  await wait(1700)
  await click('settings')
  await p.locator('#quality').selectOption('1.28')
  await click('close')
  await wait(1300)
  await key('p')
  await wait(320)
  await shot('live-shop')
  await key('p')
  await wait(2400)
  data.hud = await p.locator('#hud').innerText()
  await key('Escape')
  await click('leave')
  await click('back')
  await p.waitForSelector('.home')
  assert.deepEqual(data.errors, [])
  console.log({ ...data, assets: data.assets.length })
} finally {
  writeFileSync('artifacts/mobile/deploy/production.json', JSON.stringify(data, null, 2))
  await b.close()
}

import { launch } from './browser.mjs'
import assert from 'node:assert/strict'
import { writeFileSync, mkdirSync } from 'node:fs'
mkdirSync('artifacts/phase4/pages/', { recursive: true })
const browser = await launch()
try {
  const report = { chrome: browser.version(), errors: [], steps: [], view: [568, 320] }
  const p = await browser.newPage({
    viewport: { width: 568, height: 320 },
    deviceScaleFactor: 2,
    isMobile: true,
    hasTouch: true,
  })
  p.setDefaultTimeout(17000)
  p.on('pageerror', (e) => report.errors.push(e.message))
  const tap = async (a) => {
    await p
      .locator('[data-a="' + a + '"]:visible')
      .last()
      .tap()
    console.log(a)
    report.steps.push(a)
  }
  await p.goto('http://127.0.0.1:5173/')
  await tap('guide')
  await tap('keys')
  await tap('close')
  await tap('settings')
  await p.locator('#mute').tap()
  for (const id of ['size', 'sensitivity', 'music', 'sound']) {
    const box = await p.locator('#' + id).boundingBox()
    await p.touchscreen.tap(box.x + box.width * 0.3, box.y + box.height / 2)
  }
  await p.locator('#stickMode').selectOption('floating')
  await p.locator('#quality').selectOption('0.68')
  await tap('close')
  const opts = await p.evaluate(() => JSON.parse(localStorage.getItem('gods-prefs')))
  report.saved = opts
  assert.equal(opts.muted, true)
  assert.equal(opts.stick, 'floating')
  assert.equal(opts.mobileQuality, 0.68)
  await tap('muted')
  await tap('select')
  await tap('back')
  await tap('select')
  await tap('pick0')
  await tap('pick2')
  await tap('pick1')
  await p.route('**/terrain.webp', (r) => r.abort(), { times: 1 })
  await tap('start')
  await p.locator('#loading [role=alert]').waitFor()
  await p.screenshot({ path: 'artifacts/phase4/pages/error.jpg', quality: 88, scale: 'css' })
  await tap('start')
  await p.locator('#field').waitFor()
  await tap('shop')
  assert(await p.locator('[data-a=buy0]').isDisabled())
  await tap('buy3')
  assert.equal((await p.evaluate(() => readGame().player.items))[0], 3)
  await tap('close')
  await tap('stats')
  await tap('close')
  await tap('settings')
  await tap('leave')
  await tap('back')
  await p.locator('.home').waitFor()
  assert.deepEqual(report.errors, [])
  writeFileSync('artifacts/phase4/pages/menu-check.json', JSON.stringify(report, null, 2))
  console.log(report)
} finally {
  await browser.close()
}

import { launch, webkit } from './browser.mjs'
import { mkdirSync, writeFileSync, readFileSync } from 'node:fs'
import assert from 'node:assert/strict'
import { networkInterfaces } from 'node:os'
const host = process.env.LAN_IP || networkInterfaces().en0?.find((i) => i.family === 'IPv4')?.address
assert.ok(
  host &&
    Object.values(networkInterfaces())
      .flat()
      .some((n) => n.address === host && n.family === 'IPv4'),
  '请指定本机的 LAN_IP',
)
const url = 'http://' + host + ':' + (process.env.ARENA_PORT || 8090) + '/'
const dir = 'artifacts/phase4/deploy/'
mkdirSync(dir, { recursive: true })
const report = { url, runs: [], errors: [] }
const index = await fetch(url)
const html = await index.text()
assert.equal(html, readFileSync('dist/index.html', 'utf8'))
report.cache = { index: index.headers.get('cache-control') }
for (const [key, path] of [
  ['art', 'art/terrain.webp'],
  ['music', 'sounds/battle.mp3'],
  ['js', html.match(/src="\/(assets\/[^"]+\.js)"/)[1]],
]) {
  const r = await fetch(url + path)
  assert.ok(r.ok && readFileSync('dist/' + path).equals(Buffer.from(await r.arrayBuffer())))
  report.cache[key] = r.headers.get('cache-control')
}
for (const engine of ['desktop', 'chrome', 'webkit']) {
  const b = engine === 'webkit' ? await webkit.launch() : await launch()
  const mobile = engine !== 'desktop'
  const p = await b.newPage(
    mobile
      ? { isMobile: true, hasTouch: true, viewport: { width: 844, height: 390 }, deviceScaleFactor: 2 }
      : { viewport: { width: 1440, height: 900 } },
  )
  p.setDefaultTimeout(8000)
  p.on('pageerror', (e) => report.errors.push(e.message))
  p.on('response', (r) => {
    if (r.status() >= 400) report.errors.push(r.url())
  })
  const press = async (sel) => (mobile ? p.locator(sel).tap() : p.locator(sel).click())
  const tap = (a) => press('[data-a="' + a + '"]:visible')
  try {
    await p.goto(url + '?slice&pilot&speed=10')
    await tap('select')
    await tap('pick3')
    await tap('start')
    await p.waitForSelector('#field')
    assert.equal(await p.locator('#stick').isVisible(), mobile)
    assert.equal(await p.evaluate(() => typeof window.readGame), 'undefined')
    await tap('shop')
    await tap('buy3')
    await tap('close')
    if (mobile) await press('[data-skill="1"]')
    else await p.keyboard.press('e')
    await p.waitForFunction(
      (m) => document.querySelector(m ? '[data-skill="1"] b' : '.spell:nth-child(2) b')?.textContent,
      mobile,
    )
    const sample = await p.evaluate(async () => {
      const times = []
      let last = performance.now()
      await new Promise((resolve) => {
        function collect() {
          const t = performance.now()
          times.push(t - last)
          last = t
          if (times.length === 120) resolve()
          else requestAnimationFrame(collect)
        }
        requestAnimationFrame(collect)
      })
      const c = document.querySelector('#field')
      return {
        frames: times.length,
        fps: (times.length * 1000) / times.reduce((x, y) => x + y, 0),
        p95ms: times.sort((a, b) => a - b)[114],
        resolution: [c.width, c.height],
        hud: document.querySelector('#hud').innerText,
        assets: performance.getEntriesByType('resource').filter((r) => r.name.includes('/sounds/')).length,
      }
    })
    assert.ok(sample.assets > 0)
    assert.ok((await p.locator('.hero strong').textContent()) === '孙悟空')
    await p.screenshot({ path: dir + 'lan-' + engine + '.jpg', scale: 'css', quality: 88 })
    report.runs.push({ engine, version: b.version(), ...sample })
  } finally {
    await b.close()
    writeFileSync(dir + 'lan.json', JSON.stringify(report, null, 2))
  }
}
console.log(report)
assert.deepEqual(report.errors, [])

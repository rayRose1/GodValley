import { launch } from './browser.mjs'
import { mkdirSync, writeFileSync } from 'node:fs'
import { cpus, arch, release } from 'node:os'
import assert from 'node:assert/strict'
const dir = 'artifacts/phase4/performance/'
mkdirSync(dir, { recursive: true })
const url = 'http://' + (process.env.ARENA_HOST || '127.0.0.1') + ':' + (process.env.ARENA_PORT || 8090) + '/'
const browser = await launch()
const log = {
  url,
  version: browser.version(),
  cpu: cpus()[0].model,
  arch: arch(),
  os: release(),
  runs: [],
  errors: [],
}
try {
  for (const quality of ['0', '0.68', '1', '1.28']) {
    const page = await browser.newPage({
      isMobile: true,
      hasTouch: true,
      deviceScaleFactor: 3,
      viewport: { width: 844, height: 390 },
    })
    page.on('pageerror', (e) => log.errors.push(e.message))
    page.on('response', (r) => {
      if (r.status() >= 400) log.errors.push(r.url())
    })
    const session = await page.context().newCDPSession(page)
    await session.send('Performance.enable')
    const metrics = async () =>
      Object.fromEntries((await session.send('Performance.getMetrics')).metrics.map((m) => [m.name, m.value]))
    const tap = (a) =>
      page
        .locator('[data-a="' + a + '"]:visible')
        .last()
        .tap()
    const coords = async (sel, id) => {
      const box = await page.locator(sel).boundingBox()
      return { id, x: box.x + box.width / 2, y: box.y + box.height / 2 }
    }
    const send = (type, ...touchPoints) => session.send('Input.dispatchTouchEvent', { type, touchPoints })
    const wait = (ms) => page.waitForTimeout(ms)
    const volume = () =>
      page.evaluate(() => performance.getEntriesByType('resource').reduce((n, r) => n + r.encodedBodySize, 0))
    await page.goto(url + '?speed=10&pilot&slice')
    await page.waitForSelector('.home')
    await wait(400)
    const lobby = await volume()
    await tap('settings')
    await page.locator('#quality').selectOption(quality)
    await tap('close')
    await tap('select')
    await tap('pick2')
    const start = Date.now()
    await tap('start')
    await page.waitForSelector('#stick')
    const loading = Date.now() - start
    await tap('shop')
    await tap('buy3')
    await tap('close')
    const stick = await coords('#stick', 1),
      attack = await coords('#attack', 2)
    await send('touchStart', stick)
    await send('touchMove', { ...stick, x: stick.x + 62 })
    await send('touchStart', attack)
    await wait(6470)
    await send('touchEnd', { ...stick, x: stick.x + 62 })
    assert.equal(await page.evaluate(() => typeof window.readGame), 'undefined')
    const before = await metrics()
    await page.evaluate(() => {
      window.intervals = []
      window.tasks = []
      const observer = new PerformanceObserver((list) =>
        tasks.push(...list.getEntries().map((e) => Math.round(e.duration))),
      )
      observer.observe({ type: 'longtask' })
      let last = performance.now()
      function frame() {
        const next = performance.now()
        intervals.push(next - last)
        last = next
        if (intervals.length < 240) requestAnimationFrame(frame)
        else observer.disconnect()
      }
      requestAnimationFrame(frame)
    })
    for (const i of [0, 2, 1]) {
      await wait(520)
      const skill = await coords('[data-skill="' + i + '"]', 3)
      await send('touchStart', skill)
      await send('touchEnd', skill)
    }
    await page.waitForFunction(() => intervals.length >= 240)
    const after = await metrics()
    const run = await page.evaluate(() => {
      const field = document.querySelector('#field')
      const ms = intervals.reduce((s, t) => s + t, 0)
      return {
        dpr: devicePixelRatio,
        canvas: [field.width, field.height],
        seconds: ms / 1000,
        frames: intervals.length,
        fps: (1000 * intervals.length) / ms,
        p95: intervals.sort((a, b) => a - b)[228],
        longTasksMs: tasks,
        score: document.querySelector('#score').innerText,
        hp: document.querySelector('#hp').innerText,
      }
    })
    Object.assign(run, {
      quality,
      loadMs: loading,
      lobbyBytes: lobby,
      totalResourceBytes: await volume(),
      heapBytes: after.JSHeapUsedSize,
    })
    for (const key of ['TaskDuration', 'ScriptDuration', 'LayoutDuration'])
      run[key + 'Ms'] = 1000 * (after[key] - before[key])
    log.runs.push(run)
    console.log(quality, run.canvas, run.fps, run.p95, run.score)
    await page.screenshot({ path: dir + 'battle-' + quality + '.jpg', quality: 92, scale: 'css' })
    await send('touchEnd')
    await page.close()
  }
  assert.deepEqual(log.errors, [])
  assert.equal(new Set(log.runs.map((r) => r.canvas[0])).size, 3)
} finally {
  writeFileSync(dir + 'mobile.json', JSON.stringify(log, null, 2))
  await browser.close()
}

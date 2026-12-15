import assert from 'node:assert/strict'
import { writeFileSync, mkdirSync } from 'node:fs'
import { launch } from './browser.mjs'
const dir = 'artifacts/phase4/performance/'
mkdirSync(dir, { recursive: true })
const b = await launch()
const p = await b.newPage({
  viewport: { width: 844, height: 390 },
  isMobile: true,
  hasTouch: true,
  deviceScaleFactor: 3,
})
// 回归期间隔离开发服热更新，防止加速时钟触发整页重载。
await p.routeWebSocket(/^ws:\/\/127\.0\.0\.1:5173\//, () => {})
const cdp = await p.context().newCDPSession(p)
const log = { chrome: b.version(), errors: [], renders: [], slowClock: [] }
p.on('pageerror', (e) => log.errors.push(e.message))
const tap = (a) =>
  p
    .locator('[data-a="' + a + '"]:visible')
    .last()
    .tap()
const size = async () =>
  p.evaluate(() => [document.getElementById('field').width, document.getElementById('field').height])
try {
  // 只数 Canvas 2D 绘图 API 调用。带插桩的运行不用于帧率结论。
  await p.addInitScript(() => {
    const proto = CanvasRenderingContext2D.prototype
    window.counts = {}
    for (const method of [
      'drawImage',
      'fill',
      'stroke',
      'fillRect',
      'strokeRect',
      'fillText',
      'strokeText',
      'createRadialGradient',
    ]) {
      const original = proto[method]
      proto[method] = function (...args) {
        const id = this.canvas.id
        if (id) {
          const row = (counts[id] ??= {})
          row[method] = (row[method] || 0) + 1
        }
        return original.apply(this, args)
      }
    }
  })
  const now = Date.now()
  await p.clock.install({ time: now })
  await p.clock.pauseAt(now + 1000)
  await p.goto('http://127.0.0.1:5173/')
  await tap('select')
  await tap('pick2')
  await tap('start')
  await p.waitForSelector('#stick')
  const capture = async (stage) => {
    const sample = await p.evaluate((stage) => {
      const { time, units, frames } = readGame()
      return { stage, time, units, frames, counts }
    }, stage)
    log.renders.push(sample)
  }
  await p.clock.fastForward(17)
  const initial = await size()
  log.slowClock.push(initial)
  for (let i = 0; i < 2; i++) {
    for (let j = 0; j < 32; j++) await p.clock.fastForward(100)
    log.slowClock.push(await size())
  }
  assert.ok(log.slowClock.at(-1)[0] < initial[0])
  await tap('settings')
  await p.locator('#quality').selectOption('1')
  await tap('close')
  const profile = async (stage) => {
    await p.evaluate(() => (window.counts = {}))
    await p.clock.runFor(960)
    await capture(stage)
  }
  await capture('start')
  await profile('base')
  const box = await p.locator('#stick').boundingBox()
  const stick = { id: 1, x: box.x + box.width / 2, y: box.y + box.height / 2 }
  const send = (type, ...touchPoints) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints })
  await send('touchStart', stick)
  await send('touchMove', { ...stick, x: stick.x + 60 })
  for (let i = 0; i < 75; i++) await p.clock.fastForward(100)
  await send('touchEnd')
  await p.locator('[data-skill="2"]').tap()
  await capture('contact')
  await profile('battle')
  assert.deepEqual(log.errors, [])
  assert.ok(log.renders.at(-1).counts.field.drawImage > 0)
  // 在同一局切回自动档，按 16ms 一帧模拟稳定时钟，确保能回升且不会超过初始上限。
  await tap('settings')
  await p.locator('#quality').selectOption('0')
  await tap('close')
  log.recovered = []
  for (let n = 0; n < 2; n++) {
    await p.clock.runFor(12600)
    log.recovered.push(await size())
  }
  assert.deepEqual(log.recovered.at(-1), initial)
  assert.deepEqual(log.errors, [])
  console.log(log)
  writeFileSync(dir + 'canvas.json', JSON.stringify(log, null, 2))
} finally {
  await b.close()
}

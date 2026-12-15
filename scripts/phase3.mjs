import { launch } from './browser.mjs'
import { writeFileSync, mkdirSync } from 'node:fs'
import assert from 'node:assert/strict'

const dir = 'artifacts/phase4/controls/'
mkdirSync(dir, { recursive: true })
const browser = await launch()
const report = { version: browser.version(), errors: [], samples: [] }
const url = 'http://127.0.0.1:5173/'
async function run(touch) {
  const label = touch ? 'mobile' : 'pc'
  const page = await browser.newPage({
    hasTouch: touch,
    isMobile: touch,
    deviceScaleFactor: touch ? 2 : 1,
    viewport: touch ? { width: 568, height: 320 } : { width: 1366, height: 768 },
  })
  page.setDefaultTimeout(5000)
  page.on('pageerror', (e) => report.errors.push(e.message))
  await page.routeWebSocket(/^ws:\/\/127\.0\.0\.1:5173\//, () => {})
  const choose = (action) => page.locator('[data-a="' + action + '"]:visible').first()
  const press = async (a) => (touch ? choose(a).tap() : choose(a).click())
  const get = () => page.evaluate(() => readGame())
  const tick = async (n) => {
    for (let i = 0; i < n; i++) await page.clock.fastForward(100)
  }
  const sample = async (stage) => {
    const { time, locked, player, difficulty } = await get()
    const fit = await page.evaluate(() => {
      const list = document.querySelectorAll(
        '.shop-grid button,#focusBar button,#quick,#difficulty,.enter button',
      )
      return Array.from(list)
        .filter((el) => {
          const b = el.getBoundingClientRect()
          if (!b.width || !b.height) return false
          return (
            b.top < 0 ||
            b.bottom > innerHeight ||
            b.left < 0 ||
            b.right > innerWidth ||
            !el.contains(document.elementFromPoint(b.x + b.width / 2, b.y + b.height / 2))
          )
        })
        .map((el) => el.outerHTML.slice(0, 90))
    })
    await page.screenshot({
      path: dir + label + '-' + stage + '.jpg',
      scale: 'css',
      quality: 92,
      animations: 'disabled',
    })
    report.samples.push({
      label,
      stage,
      time,
      locked,
      items: player.items,
      gold: player.gold,
      difficulty,
      fit,
    })
    assert.deepEqual(fit, [])
  }
  const now = Date.now()
  await page.clock.install({ time: now })
  await page.clock.pauseAt(now + 1000)
  await page.goto(url + '?speed=5')
  await press('select')
  for (const d of [0, 1, 2, 3]) await page.locator('#difficulty').selectOption(String(d))
  await press('pick2')
  assert.equal(await page.locator('#difficulty').inputValue(), '3')
  await press('start')
  await page.waitForSelector('#field')
  assert.equal((await get()).difficulty, 3)
  await press('shop')
  for (const n of [1, 2, 0]) {
    await press('plan' + n)
    assert.equal(await choose('plan' + n).getAttribute('aria-pressed'), 'true')
  }
  await press('outfit')
  assert.deepEqual((await get()).player.items, [3])
  for (const n of [1, 3, 2]) await press('tier' + n)
  await press('gear15')
  assert.equal(await choose('buy15').isDisabled(), true)
  assert.match(await choose('reserve15').textContent(), /580/)
  await press('reserve15')
  await sample('reserve')
  await press('reserve15')
  assert.match(await choose('reserve15').textContent(), /^预购/)
  await press('reserve15')
  await press('close')
  assert.equal(await choose('quick').count(), 0)
  await tick(220)
  await sample('quick')
  assert.equal(await choose('quick').count(), 1)
  await press('quick')
  assert.deepEqual((await get()).player.items, [15])
  await press('shop')
  assert.equal(await choose('buy15').isDisabled(), true)
  await press('tier3')
  assert.equal(await choose('buy21').isDisabled(), true)
  await press('tier2')
  await sample('upgrade')
  const before = (await get()).player.gold
  await press('sell15')
  assert.equal((await get()).player.gold, before + 658)
  assert.deepEqual((await get()).player.items, [])
  await press('outfit')
  await press('close')
  await press('settings')
  await press('leave')
  await press('back')
  await press('select')
  await page.locator('#difficulty').selectOption('1')
  await press('start')
  await page.waitForSelector('#field')
  await tick(1)
  assert.deepEqual((await get()).player.items, [])
  const cdp = await page.context().newCDPSession(page)
  const send = (type, ...touchPoints) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints })
  if (touch) {
    const b = await page.locator('#stick').boundingBox()
    const stick = { id: 1, x: b.x + b.width / 2, y: b.y + b.height / 2 }
    await send('touchStart', stick)
    await send('touchMove', { ...stick, x: stick.x + 55 })
  } else await page.keyboard.down('d')
  for (let i = 0; i < 22 && !(await page.locator('#focusBar button:visible').count()); i++) await tick(1)
  if (touch) await send('touchEnd')
  else await page.keyboard.up('d')
  const target = page.locator('#focusBar button:visible').first()
  const action = await target.getAttribute('data-a')
  const id = Number(action.slice(4))
  if (touch) await press(action)
  else await page.keyboard.press('f')
  assert.equal((await get()).locked, id)
  await tick(1)
  assert.equal(await choose(action).getAttribute('aria-pressed'), 'true')
  await sample('lock')
  await press(action)
  assert.equal((await get()).locked, 0)
  await press(action)
  assert.equal((await get()).locked, id)
  if (!touch) {
    // 施法后 100ms 预输入，开店应清空待发指令，关闭后不误放。随后验证正常连招。
    await page.keyboard.press('q')
    await page.clock.fastForward(20)
    await page.keyboard.press('e')
    assert.equal((await get()).player.cd[1], 0)
    await page.keyboard.press('p')
    await page.keyboard.press('p')
    await tick(1)
    assert.equal((await get()).player.cd[1], 0)
    await page.keyboard.press('e')
    await page.clock.fastForward(20)
    await page.keyboard.press('r')
    assert.equal((await get()).player.cd[2], 0)
    await tick(1)
    const state = await get()
    assert.equal(state.trace['self.rain'], 1)
    await sample('chain')
  }
  await page.close()
}
try {
  for (const touch of [true, false]) await run(touch)
  assert.deepEqual(report.errors, [])
  report.passed = true
} finally {
  writeFileSync(dir + 'result.json', JSON.stringify(report, null, 2) + '\n')
  console.log(report)
  await browser.close()
}
